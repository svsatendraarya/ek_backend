// services/postOrder/exchangeRefundService.js

const axios = require("axios");
const OrderItem = require("../../models/OrderItem");
const { getBaseUrlFromRequest } = require("../generateBaseURL/getBaseUrl");
const { computeNetPaidBreakup } = require("../pricing/discountAllocator");

// Helper: named order items for snapshot
async function getOrderItemsWithNames(order_id, order_item_ids) {
    const docs = await OrderItem.find({
        order_id,
        _id: { $in: order_item_ids }
    })
        .populate("product_id", "product_name")
        .lean();

    const list = [];
    for (const doc of docs) {
        list.push({
            _id: doc._id,
            product_name: doc.product_id ? doc.product_id.product_name : "Unknown Product",
            quantity: doc.quantity,
            line_total: Number(doc.total_item_price || 0)
        });
    }
    return list;
}

// ADD: Build Return-style proportional allocation rows from per-item net
async function buildProportionalRefundAllocation({ order_id, order_item_ids, difference_amount }) {
    const totalRefund = Math.abs(Number(difference_amount || 0));
    if (totalRefund <= 0) {
        return { totalRefund: 0, allocationRows: [] };
    }

    const items = await OrderItem.find({ order_id, _id: { $in: order_item_ids } }).lean();
    const breakup = await computeNetPaidBreakup({ order_id, selected_item_ids: order_item_ids });

    const perItemNet = breakup.perItemNet || {};
    const perItemDiscountMap = breakup.perItemDiscountMap || {};

    let sumNet = 0;
    for (const it of items) {
        sumNet += Number(perItemNet[String(it._id)] || 0);
    }
    if (sumNet <= 0) {
        return { totalRefund, allocationRows: [] };
    }

    const allocationRows = [];
    let running = 0;
    for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const key = String(item._id);

        const lineTotal = Number(item.total_item_price || 0);
        const discountApportioned = Number(perItemDiscountMap[key] || 0);

        let share = (Number(perItemNet[key] || 0) / sumNet) * totalRefund;
        const isLast = i === items.length - 1;

        if (!isLast) {
            share = Math.round(share * 100) / 100;
            running += share;
        }
        if (isLast) {
            share = totalRefund - running;
        }

        allocationRows.push({
            order_item_id: item._id,
            line_total: lineTotal,
            discount_apportioned: discountApportioned,
            net_refund: share
        });
    }

    return { totalRefund, allocationRows };
}


// Manual refund snapshot (Other)
async function pushManualRefundRecordToExchange({ exchangeRequest, orderItems, allocationRows }) {
    const amountByItemId = {};
    for (const row of allocationRows) {
        amountByItemId[String(row.order_item_id)] = Number(row.net_refund || 0);
    }

    const itemsSnapshot = orderItems.map((it) => ({
        order_item_id: it._id,
        product_name: it.product_name,
        quantity: it.quantity,
        refund_amount: Number(amountByItemId[String(it._id)] || 0)
    }));

    let totalAmount = 0;
    for (const it of itemsSnapshot) totalAmount += Number(it.refund_amount || 0);

    const record = {
        refund_id: `MANUAL-EXCHANGE-${exchangeRequest._id}-${Date.now()}`,
        gateway: "Other",
        items: itemsSnapshot,
        amount: totalAmount,
        currency: "INR",
        notes: { mode: "MANUAL_OFFLINE" },
        status: "PENDING",
        created_at: new Date()
    };

    exchangeRequest.refund_gateway_records = Array.isArray(exchangeRequest.refund_gateway_records)
        ? exchangeRequest.refund_gateway_records
        : [];
    exchangeRequest.refund_gateway_records.push(record);
    await exchangeRequest.save();

    return record;
}



// Gateway refund via existing Order routes + snapshot
async function triggerPrepaidRefundForExchange({ 
        req,
        exchangeRequest,
        order,
        amount,
        allocationRows
    }) {
    // Base URL for callback
    let baseUrl = process.env.PUBLIC_BASE_URL || getBaseUrlFromRequest(req);
    if (baseUrl.startsWith("http://")) baseUrl = baseUrl.replace("http://", "https://");

    const order_item_ids = exchangeRequest.original_order_item_ids;

    let gatewayName = "Other";
    let endpointUrl = "";
    let payload = {};

    // Determine endpoint + payload based on original order payment gateway
    if (order.payment_gateway === "Razorpay") {
        gatewayName = "Razorpay";
        endpointUrl = `${baseUrl}/api/orders/razorpay-refund`;
        payload = { payment_id: order.payment_id, amount, refunded_item_ids: order_item_ids };
    }
    if (order.payment_gateway === "PhonePe") {
        gatewayName = "PhonePe";
        endpointUrl = `${baseUrl}/api/orders/phonepe-refund`;
        payload = { order_id: order._id, amount, refunded_item_ids: order_item_ids };
    }

    const namedItems = await getOrderItemsWithNames(order._id, order_item_ids);

    if (!endpointUrl) {
        const manual = await pushManualRefundRecordToExchange({
            exchangeRequest,
            orderItems: namedItems,
            allocationRows
        });
        return { type: "MANUAL", manual_refund: manual };
    }

    // Call the endpoint
    const response = await axios.post(
        endpointUrl, payload, {
        headers: { "Content-Type": "application/json" },
        maxRedirects: 0 
    });
    const body = response.data;

    let refundId = null;
    let statusText = null;
    let speedRequested = null;
    let speedProcessed = null;

    const razorData = body && body.refund;
    if (gatewayName === "Razorpay" && razorData) {
        refundId = razorData.id || razorData.refund_id || null;
        statusText = razorData.status || null;
        speedRequested = razorData.speed_requested || null;
        speedProcessed = razorData.speed_processed || null;
    }
    const phonePeDetails = body && body.details;
    if (gatewayName === "PhonePe") {
        refundId = body.refundId || (phonePeDetails && phonePeDetails.refundId) || body.refund_id || null;
        statusText = body.state || (phonePeDetails && phonePeDetails.state) || null;
        speedRequested = body.speed_requested || null;
        speedProcessed = body.speed_processed || null;
    }

    const amountByItemId = {};
    for (const row of allocationRows) {
        amountByItemId[String(row.order_item_id)] = Number(row.net_refund || 0);
    }

    const itemsSnapshot = namedItems.map((it) => ({
        order_item_id: it._id,
        product_name: it.product_name,
        quantity: it.quantity,
        refund_amount: Number(amountByItemId[String(it._id)] || 0)
    }));

    const record = {
        refund_id: refundId || `${gatewayName}-EXCHANGE-${exchangeRequest._id}-${Date.now()}`,
        gateway: gatewayName,
        items: itemsSnapshot,
        amount: Number(amount || 0),
        currency: "INR",
        notes: body || {},
        speed_requested: speedRequested || undefined,
        speed_processed: speedProcessed || undefined,
        status: statusText || "PENDING",
        created_at: new Date()
    };

    exchangeRequest.refund_gateway_records = Array.isArray(exchangeRequest.refund_gateway_records)
        ? exchangeRequest.refund_gateway_records
        : [];
    exchangeRequest.refund_gateway_records.push(record);
    await exchangeRequest.save();

    return { type: "PG", refund_response: body };
}

module.exports = {  
    triggerPrepaidRefundForExchange,
    buildProportionalRefundAllocation,
    pushManualRefundRecordToExchange,
    getOrderItemsWithNames
};
