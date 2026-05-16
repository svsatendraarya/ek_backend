// controllers/shiprocket-Controller.js:-

const axios = require("axios");
const User = require("../models/User");
const Order = require("../models/Order"); 
const logAction = require("../middlewares/auditLogger");
const { sendOrderCancellationEmail } = require("../middlewares/sendEmail");
const { 
    getShiprocketToken,
    createShiprocketReturnOrder,
 } = require("../middlewares/shiprocket");




// GET all Shiprocket orders
const fetchShiprocketOrders = async (req, res) => {
    try {
        const token = await getShiprocketToken();

        const response = await axios.get(
            "https://apiv2.shiprocket.in/v1/external/orders",
            {
                headers: { Authorization: `Bearer ${token}` },
            }
        );

        res.status(200).json(response.data);
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch orders", error: err.message });
    }
};




// GET Shiprocket Order by MongoDB Order ID (extracted from channel_order_id)
const fetchShiprocketOrderByOrderId = async (req, res) => {
    const { order_id } = req.params;

    try {
        const token = await getShiprocketToken();

        // Prepare channel_order_id in the same format used while creating orders on Shiprocket
        const channelOrderId = `ORDER-${order_id}`;

        // --- Primary attempt: strict filter using filter_by=channel_order_id & filter=<value>
        const filteredResponse = await axios.get(
            `https://apiv2.shiprocket.in/v1/external/orders?filter_by=channel_order_id&filter=${encodeURIComponent(channelOrderId)}&per_page=50&sort_by=id&sort=DESC`,
            {
                headers: { Authorization: `Bearer ${token}` },
            }
        );

        let matchingOrder = null;

        if (filteredResponse?.data?.data && Array.isArray(filteredResponse.data.data)) {
            // Find exact match by channel_order_id to avoid picking a wrong record
            matchingOrder = filteredResponse.data.data.find(
                (o) => String(o?.channel_order_id) === String(channelOrderId)
            );
        }

        // --- Fallback attempt: use `search` param (works for AWB / channel order id on many accounts)
        if (!matchingOrder) {
            const searchResponse = await axios.get(
                `https://apiv2.shiprocket.in/v1/external/orders?search=${encodeURIComponent(channelOrderId)}&per_page=50&sort_by=id&sort=DESC`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                }
            );

            if (searchResponse?.data?.data && Array.isArray(searchResponse.data.data)) {
                matchingOrder = searchResponse.data.data.find(
                    (o) => String(o?.channel_order_id) === String(channelOrderId)
                );
            }
        }

        if (!matchingOrder) {
            return res.status(404).json({ message: "No matching Shiprocket order found!" });
        }

        return res.status(200).json({
            message: "Shiprocket order fetched successfully",
            shiprocket_order: matchingOrder,
        });

    } catch (err) {
        return res.status(500).json({
            message: "Failed to fetch Shiprocket order",
            error: err.response?.data || err.message,
        });
    }
};




// cancel specific order by Shiprocket order ID
const cancelShiprocketOrder = async (req, res) => {
    const { id } = req.params;

    try {
        const token = await getShiprocketToken();

        // Cancel order in Shiprocket
        const response = await axios.post(
            "https://apiv2.shiprocket.in/v1/external/orders/cancel",
            { ids: [id] },
            {
                headers: { Authorization: `Bearer ${token}` },
            }
        );

        // Get the cancelled order details to extract `channel_order_id`
        const cancelledOrderRes = await axios.get(
            `https://apiv2.shiprocket.in/v1/external/orders/show/${id}`,
            {
                headers: { Authorization: `Bearer ${token}` },
            }
        );

        const channelOrderId = cancelledOrderRes.data?.data?.channel_order_id;

        if (!channelOrderId || !channelOrderId.startsWith("ORDER-")) {
            return res.status(400).json({ message: "Invalid channel_order_id format" });
        }

        // Extract MongoDB Order ID from channel_order_id
        const extractedOrderId = channelOrderId.replace("ORDER-", "");

        // Update local DB Order
        const localOrder = await Order.findByIdAndUpdate(
            extractedOrderId,
            {
                order_status: "Cancelled",
                payment_status: "Cancelled",
                admin_remark: "Cancelled via Shiprocket API",
                shiprocket_cancel_order_id: id,
            },
            { new: true }
        );

        // Log order cancellation via Shiprocket
        await logAction({
            action_type: "SHIPROCKET_ORDER_CANCELLED",
            user_id: localOrder.user_id,
            metadata: {
                order_number: localOrder.order_number,
                order_status: localOrder.order_status,
                cancel_source: "Shiprocket API",
                shiprocket_order_id: id
            }
        });

        if (!localOrder) {
            return res.status(404).json({ message: "No matching local order found in DB" });
        }

        const user = await User.findById(localOrder.user_id).select("email");

        if (user?.email) {
            await sendOrderCancellationEmail(user.email, localOrder.order_number);
        }

        return res.status(200).json({
            message: "Order cancelled successfully",
            shiprocket: response.data,
            local_order: localOrder,
        });

    } catch (err) {
        console.error("Shiprocket Cancel Error:", err.response?.data || err.message);
        return res.status(500).json({
            message: "Failed to cancel order",
            error: err.response?.data || err.message,
        });
    }
};




// Create Return Shiprocket Order 
const returnShiprocketOrder = async (req, res) => {
    try {
        const { shiprocket_order_id } = req.params;

        const order = await Order.findOne({ shiprocket_order_id })
          .populate("shipping_address")
          .populate("user_id");

        if (!order) {
            return res.status(404).json({ message: "Order not found!" });
        }

        const shippingAddress = order.shipping_address;
        const user = order.user_id;

        const payload = {
            order_id: `RETURN-${order._id}`,
            order_date: new Date().toISOString().split("T")[0],
            pickup_location: "Primary",
            pickup_customer_name: shippingAddress.address_name || "Customer",
            pickup_address: shippingAddress.street,
            pickup_city: shippingAddress.city,
            pickup_state: shippingAddress.state,
            pickup_country: "India",
            pickup_pincode: shippingAddress.pincode,
            pickup_phone: shippingAddress.phone_number,
            billing_customer_name: shippingAddress.address_name || "Customer",
            billing_address: shippingAddress.street,
            billing_city: shippingAddress.city,
            billing_state: shippingAddress.state,
            billing_country: "India",
            billing_pincode: shippingAddress.pincode,
            billing_email: user.email,
            billing_phone: shippingAddress.phone_number,
            order_items: [
                {
                    name: "Return Product",
                    sku: "ReturnSKU",
                    units: 1,
                    selling_price: 100,
                },
            ],
            payment_method: "Prepaid",
            sub_total: 100,
            length: 10,
            breadth: 10,
            height: 10,
            weight: 1,
        };

        const result = await createShiprocketReturnOrder(payload);

        // Log return order creation via Shiprocket
        await logAction({
            action_type: "SHIPROCKET_RETURN_INITIATED",
            user_id: order.user_id._id,
            metadata: {
                order_number: order.order_number,
                return_order_id: result?.order_id || null,
                source: "Shiprocket Return API"
            }
        });

        res.status(200).json({
            message: "Return initiated successfully",
            data: result,
        });

    } catch (error) {
        console.error("Shiprocket Return Error:", error.response?.data || error.message);
        res.status(500).json({ message: "Failed to initiate return", error: error.message });
    }
};


module.exports = {
    fetchShiprocketOrders,
    fetchShiprocketOrderByOrderId,
    cancelShiprocketOrder,
    returnShiprocketOrder,
};
