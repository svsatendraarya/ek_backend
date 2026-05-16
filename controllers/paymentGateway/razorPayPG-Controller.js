// controllers/paymentGateway/razorpayPG-Controller.js:-

const axios = require("axios");
const crypto = require("crypto");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Notification = require("../../models/Notification");
const Cart = require("../../models/Cart");
const CartItem = require("../../models/CartItem");
const { sendOrderConfirmationEmail } = require("../../middlewares/sendEmail");
const razorpayInstance = require("../../middlewares/razorpay");
const logAction = require("../../middlewares/auditLogger");



// Razorpay Payment Success Verification Route
const verifyRazorpayPayment = async (req, res) => {
    try {
        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
        } = req.body;

        const hmac = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET);
        hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
        const generatedSignature = hmac.digest("hex");

        if (generatedSignature !== razorpay_signature) {
            return res.status(400).json({ message: "Invalid payment signature" });
        }

        const order = await Order.findOne({ razorpay_order_id })
            .populate("shipping_address")
            .populate("user_id")
            .populate("billing_address");

        if (!order) return res.status(404).json({ message: "Order not found!" });

        order.payment_status = "Paid";
        order.payment_id = razorpay_payment_id;
        order.order_status = "Pending";
        await order.save();

        // await sendToShiprocket(order._id);

        // 1. Fetch cart items
        const cartItems = await CartItem.find({ cart_id: order.cart_id }).populate("product_id");

        // 2. Recreate order items (if not already created)
        const existingOrderItems = await OrderItem.find({ order_id: order._id });
        if (existingOrderItems.length === 0) {
            for (const item of cartItems) {
                if (!item.product_id) continue;

                await OrderItem.create({
                    order_id: order._id,
                    product_id: item.product_id._id,
                    variant_id: item.variant_id || null,
                    quantity: item.quantity,
                    price: item.price,
                    total_item_price: item.total_item_price
                });
            }
        }

        // 3. Now safely fetch for Shiprocket
        const orderItems = await OrderItem.find({ order_id: order._id }).populate("product_id");

        // 4. Clean up cart
        await CartItem.deleteMany({ cart_id: order.cart_id });
        await Cart.findByIdAndUpdate(order.cart_id, { total_cart_price: 0 });


        for (const item of orderItems) {
            const product = item.product_id;
            if (!product) continue;

            if (product.product_type === "Simple Product") {
                product.stock_availability = Math.max(0, product.stock_availability - item.quantity);
                await product.save();
            }

            if (item.variant_id) {
                const variantIndex = product.product_variants.findIndex(
                    (v) => v._id.toString() === item.variant_id.toString()
                );
                if (variantIndex !== -1) {
                    product.product_variants[variantIndex].variant_stock_availability = Math.max(
                        0,
                        product.product_variants[variantIndex].variant_stock_availability - item.quantity
                    );
                    await product.save();
                }
            }
        }

        await Notification.create({
            userId: order.user_id._id,
            type: "Payment",
            message: `Razorpay payment successful for Order #${order.order_number}.`,
            targetUrl: `/orders/${order._id}`,
            priority: "High",
        });

        req.io.to(order.user_id._id.toString()).emit("notification", {
            type: "Payment",
            message: `Order #${order.order_number} paid successfully via Razorpay.`,
        });


        // Log successful Razorpay payment
        await logAction({
            action_type: "PAYMENT_SUCCESS",
            user_id: order.user_id._id,
            metadata: {
                order_number: order.order_number,
                payment_status: order.payment_status,
                payment_gateway: "Razorpay",
                payment_id: razorpay_payment_id
            }
        });

        // Attach order_items for email template
        order.order_items = orderItems;
        // Send confirmation email after payment success
        await sendOrderConfirmationEmail(
            order.user_id.email,
            order.order_number,
            order,
            order.user_id
        );

        return res.status(200).json({ message: "Payment verified and order confirmed!", data: order });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Refund Razor Pay Order
const initiateRazorpayRefund = async (req, res) => {
    try {
        const { payment_id, amount } = req.body;

        if (!payment_id) {
            return res.status(400).json({ message: "Missing payment ID" });
        }

        // Find the order for record-keeping
        const order = await Order.findOne({ payment_id });
        if (!order) {
            return res.status(404).json({ message: "Order not found for this payment ID" });
        }

        // Prevent refund for COD orders
        if (order.payment_method === "COD") {
            return res.status(400).json({ message: "Refund not allowed for COD orders." });
        }

        // Prepare refund payload
        const refundPayload = {};
        if (amount) {
            refundPayload.amount = amount * 100; // Convert to paise
        }

        // Call Razorpay Refund API
        const response = await axios.post(
            `https://api.razorpay.com/v1/payments/${payment_id}/refund`,
            refundPayload,
            {
                auth: {
                    username: process.env.RAZORPAY_KEY_ID,
                    password: process.env.RAZORPAY_KEY_SECRET
                },
                headers: {
                    "Content-Type": "application/json"
                }
            }
        );

        const refund = response.data;

        // Fetch refunded items from request
        const refundedItems = await OrderItem.find({ 
            order_id: order._id, 
            _id: { $in: req.body.refunded_item_ids || [] } 
        }).populate("product_id", "product_name");

        // Store refund details in DB
        order.refunds = order.refunds || [];
        order.refunds.push({
            refund_id: refund.id,
            gateway: "Razorpay",
            items: refundedItems.map(item => ({
                order_item_id: item._id,
                product_name: item.product_id?.product_name || "Unknown Product",
                quantity: item.quantity,
                refund_amount: item.total_item_price
            })),
            amount: refund.amount / 100, // Convert from paise to ₹
            currency: refund.currency,
            notes: refund.notes,
            speed_requested: refund.speed_requested,
            speed_processed: refund.speed_processed,
            status: refund.status,
            created_at: new Date(refund.created_at * 1000),
        });

        await order.save();

        return res.status(200).json({
            message: "Refund initiated successfully!",
            refund,
        });

    } catch (error) {
        console.error("Refund error:", error.response?.data || error.message);
        return res.status(500).json({
            message: "Refund failed",
            error: error.response?.data || error.message,
        });
    }
};




// Razorpay Payment Failure Handling Route
const markPaymentFailed = async (req, res) => {
    try {
        const { razorpay_order_id, reason } = req.body;

        const order = await Order.findOne({ razorpay_order_id });
        if (!order) return res.status(404).json({ message: "Order not found!" });

        if (order.payment_status === "Paid") {
            return res.status(200).json({ message: "Order is already paid." });
        }

        order.payment_status = "Failed";
        order.order_status = "Failed";
        await order.save();

        // Optional: Clean up cart
        await CartItem.deleteMany({ cart_id: order.cart_id });
        await Cart.findByIdAndUpdate(order.cart_id, { total_cart_price: 0 });

        await Notification.create({
            userId: order.user_id,
            type: "Payment",
            message: `Payment failed for Order #${order.order_number}. Reason: ${reason}`,
            targetUrl: `/orders/${order._id}`,
            priority: "Medium",
        });

        req.io.to(order.user_id.toString()).emit("notification", {
            type: "Payment",
            message: `Order #${order.order_number} failed due to payment error.`,
        });

        return res.status(200).json({ message: "Order marked as failed." });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Fetch Razorpay All Orders
const fetchRazorpayOrders = async (req, res) => {
    try {
        const { from, to, count = 100, skip = 0 } = req.query; // Optional filters

        const params = {
            count, // No. of orders to fetch
            skip,  // For pagination
        };

        // If from-to dates are provided, add them (in Unix timestamp in seconds)
        if (from) params.from = Math.floor(new Date(from).getTime() / 1000);
        if (to) params.to = Math.floor(new Date(to).getTime() / 1000);

        const response = await razorpayInstance.orders.all(params);

        res.status(200).json({
            message: "Razorpay orders fetched successfully!",
            data: response
        });
    } catch (error) {
        console.error("Error fetching Razorpay orders:", error);
        res.status(500).json({
            message: "Failed to fetch Razorpay orders.",
            error: error.message
        });
    }
};



// Fetch Razorpay order by MongoDB Order ID (stored in receipt field)
const fetchRazorpayOrderByMongoOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        if (!order_id) {
            return res.status(400).json({ message: "Missing MongoDB Order ID" });
        }

        // Receipt format: order_rcptid_<order_id>
        const receiptValue = `order_rcptid_${order_id}`;

        // Fetch all Razorpay orders (you can use filters here if needed)
        const response = await razorpayInstance.orders.all({
            count: 100, // adjust count as needed
        });

        // Search for order with matching receipt
        const matchingOrder = response.items.find(
            (order) => order.receipt === receiptValue
        );

        if (!matchingOrder) {
            return res.status(404).json({
                message: "No Razorpay order found for given MongoDB Order ID",
            });
        }

        return res.status(200).json({
            message: "Razorpay order found!",
            data: matchingOrder,
        });
    } catch (error) {
        console.error("Error fetching Razorpay order by Mongo Order ID:", error);
        res.status(500).json({
            message: "Failed to fetch Razorpay order.",
            error: error.message,
        });
    }
};



module.exports = {
    verifyRazorpayPayment,
    initiateRazorpayRefund,
    markPaymentFailed,
    fetchRazorpayOrders,
    fetchRazorpayOrderByMongoOrderId,
};
