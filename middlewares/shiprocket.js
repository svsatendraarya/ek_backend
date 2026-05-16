// middlewares/shiprocket.js
const axios = require("axios");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");

let token = null;

const SHIPROCKET_EMAIL = process.env.SHIPROCKET_EMAIL;
const SHIPROCKET_PASSWORD = process.env.SHIPROCKET_PASSWORD;

// Get Authentication Token
async function getShiprocketToken() {
    if (token) return token;

    const response = await axios.post("https://apiv2.shiprocket.in/v1/external/auth/login", {
        email: SHIPROCKET_EMAIL,
        password: SHIPROCKET_PASSWORD,
    });

    token = response.data.token;
    return token;
}

// Create Shiprocket Order
async function createShiprocketOrder(orderPayload) {
    const authToken = await getShiprocketToken();

    const response = await axios.post(
        "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc",
        orderPayload,
        {
            headers: {
                Authorization: `Bearer ${authToken}`,
            },
        }
    );

    return response.data;
}



// Creates a return order on the Shiprocket platform.
async function createShiprocketReturnOrder(payload) {
    const token = await getShiprocketToken();

    const response = await axios.post(
        "https://apiv2.shiprocket.in/v1/external/orders/create/return",
        payload,
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );

    return response.data;
}


// Generate payload and send to Shiprocket
async function sendToShiprocket(orderId) {
    const order = await Order.findById(orderId)
        .populate("shipping_address")
        .populate("user_id");

    const orderItems = await OrderItem.find({ order_id: order._id }).populate("product_id");

    if (!order || !orderItems.length) {
        console.error("Shiprocket: Invalid order or no items");
        return;
    }

    const primaryItem = orderItems[0];

    const getDimensions = (item) => {
        const product = item.product_id;
        return {
            length: product?.dimensions?.length || 10,
            breadth: product?.dimensions?.width || 10,
            height: product?.dimensions?.height || 10,
            weight: (product?.weight || 1) * item.quantity,
        };
    };

    const dims = getDimensions(primaryItem);

    const shiprocketItems = orderItems.map((item) => {
        const product = item.product_id;
        const variant = product?.product_variants?.find(
            (v) => v._id.toString() === item.variant_id?.toString()
        );

        return {
            name: product?.product_name || "Product",
            sku: variant?.sku || product?.sku || "SKU",
            units: item.quantity,
            selling_price: item.price,
        };
    });

    const shippingAddress = order.shipping_address;
    const user = order.user_id;

    const orderPayload = {
        order_id: `ORDER-${order._id}`,
        order_date: new Date().toISOString().split("T")[0],
        pickup_location: "Primary",
        billing_customer_name: shippingAddress.address_name?.split(" ")[0] || "Customer",
        billing_last_name: shippingAddress.address_name?.split(" ")[1] || "NA",
        billing_address: shippingAddress.street,
        billing_city: shippingAddress.city,
        billing_state: shippingAddress.state,
        billing_country: "India",
        billing_pincode: /^[0-9]{6}$/.test(shippingAddress.pincode)
            ? shippingAddress.pincode
            : "110001",
        billing_email: user.email || "",
        billing_phone: shippingAddress.phone_number,
        shipping_is_billing: true,
        order_items: shiprocketItems,
        payment_method: order.payment_method === "COD" ? "COD" : "Prepaid",
        sub_total: order.total_order_price,
        length: dims.length,
        breadth: dims.breadth,
        height: dims.height,
        weight: dims.weight,
    };

    try {
        await createShiprocketOrder(orderPayload);
        // console.log(`Shiprocket order created for Order #${order.order_number}`);
    } catch (err) {
        console.error("Shiprocket Order Failed:", err.response?.data || err.message);
    }
}

module.exports = {
    getShiprocketToken,
    createShiprocketOrder,
    sendToShiprocket,
    createShiprocketReturnOrder,
};
