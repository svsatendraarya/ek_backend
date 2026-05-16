// services/postOrder/exchangeHelper.js:-

const axios = require("axios");
const OrderItem = require("../../models/OrderItem");


// --------- Compute Original Order Value ---------
const computeOriginalItemsTotal = async ({ original_order_id, original_order_item_ids }) => {
    const items = await OrderItem.find({
        order_id: original_order_id,
        _id: { $in: original_order_item_ids }
    });

    return items.reduce((sum, orderItem) => {
        return sum + Number(orderItem.total_item_price || 0);
    }, 0);
};



// --------- Get unit price of product / variant ---------
const getUnitPriceForProduct = (product, variant_id) => {
    if (!product) {
        return 0;
    }

    // Simple product
    if (product.product_type === "Simple Product") {
        return Number(product.price || 0);
    }

    // Variant product
    if (variant_id && product.product_variants?.length) {
        const variant = product.product_variants.find(
            (v) => String(v._id) === String(variant_id)
        );
        return Number(variant?.price || 0);
    }
    return 0;
};



// --------- Stock check for replacement ---------
const checkReplacementStock = (product, variant_id, qty) => {
    // Basic guards
    if (!product) {
        return false;
    }
    if (typeof qty !== "number") {
        return false;
    }
    if (!Number.isFinite(qty)) {
        return false;
    }
    if (qty <= 0) {
        return false;
    }

    // Product level status / visibility checks (defensive)
    // If your schema uses different flags, adjust these checks accordingly.
    if (product.status && product.status !== "Active") {
        return false;
    }
    if (product.product_visibility && product.product_visibility !== "Visible") {
        return false;
    }

    // Simple Product path
    if (product.product_type === "Simple Product") {
        const available = Number(product.stock_availability || 0);
        if (!Number.isFinite(available)) {
            return false;
        }
        return available >= qty;
    }

    // Variable Product path requires a concrete variant_id
    if (product.product_type === "Variable Product") {
        if (!variant_id) {
            return false;
        }
        if (!Array.isArray(product.product_variants) || product.product_variants.length === 0) {
            return false;
        }

        const variant = product.product_variants.find((v) => {
            return String(v._id) === String(variant_id);
        });

        if (!variant) {
            return false;
        }

        // Variant level status checks (if present in schema)
        if (variant.variant_status && variant.variant_status !== "Active") {
            return false;
        }

        const available = Number(variant.variant_stock_availability || 0);
        if (!Number.isFinite(available)) {
            return false;
        }
        return available >= qty;
    }

    // Unknown product_type
    return false;
};


// --------- COD manual refund record ---------
const pushManualCodRefundRecord = async ({
    order, amount, order_item_ids, label = "COD-EXCHANGE"
}) => {
    // Fetch items for details
    const items = await OrderItem.find({
        order_id: order._id,
        _id: { $in: order_item_ids || [] }
    }).populate("product_id", "product_name");

    // Create refund record
    const refundRecord = {
        refund_id: `${label}-${order._id}-${Date.now()}`,
        gateway: "Other",
        items: items.map((orderItem) => ({
            order_item_id: orderItem._id,
            product_name: orderItem.product_id?.product_name || "Unknown Product",
            quantity: orderItem.quantity,
            refund_amount: orderItem.total_item_price
        })),
        amount,
        currency: "INR",
        status: "PENDING",
        created_at: new Date()
    };

    // Append to order refunds
    order.refunds = order.refunds || [];
    order.refunds.push(refundRecord);
    await order.save();

    return refundRecord;
};



// --------- Prepaid refund trigger (use existing refund APIs) ---------
const triggerPrepaidRefundViaExistingAPIs = async ({
    req, order, amount, original_order_item_ids
}) => {
    const baseUrl = `${req.protocol}://${req.get("host")}`;

    // Razorpay refunds via existing route
    if (order.payment_gateway === "Razorpay") {
        const payload = {
            payment_id: order.payment_id,
            amount,
            refunded_item_ids: original_order_item_ids
        };

        // Razorpay refund API call
        const response = await axios.post(
            `${baseUrl}/api/orders/razorpay-refund`,
            payload,
            { headers: { "Content-Type": "application/json" } }
        );
        return response.data;
    }

    // PhonePe refunds via existing route
    if (order.payment_gateway === "PhonePe") {
        const payload = {
            order_id: order._id,
            amount,
            refunded_item_ids: original_order_item_ids
        };

        // PhonePe refund API call
        const response = await axios.post(
            `${baseUrl}/api/orders/phonepe-refund`,
            payload,
            { headers: { "Content-Type": "application/json" } }
        );
        return response.data;
    }

    // fallback → manual record
    return pushManualCodRefundRecord({
        order,
        amount,
        order_item_ids: original_order_item_ids,
        label: "OTHER-EXCHANGE"
    });
};


module.exports = {
    computeOriginalItemsTotal,
    getUnitPriceForProduct,
    checkReplacementStock,
    pushManualCodRefundRecord,
    triggerPrepaidRefundViaExistingAPIs,
};
