// services/postOrder/qcService.js

const axios = require("axios");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const ReturnOrder = require("../../models/postOrder/ReturnOrder");
const { computeNetPaidBreakup } = require("../pricing/discountAllocator");
const { getBaseUrlFromRequest } = require("../generateBaseURL/getBaseUrl");


// Pull item wise names and line totals for snapshot
async function getOrderItemsWithNames(order_id, order_item_ids) {
    // Load items with product name
    const docs = await OrderItem.find({
        order_id,
        _id: { $in: order_item_ids }
    }).populate("product_id", "product_name").lean();

    // Build a simple list for snapshot
    const list = [];
    for (const doc of docs) {
        const name = doc.product_id ? doc.product_id.product_name : "Unknown Product";
        list.push({
            _id: doc._id,
            product_name: name,
            quantity: doc.quantity,
            line_total: Number(doc.total_item_price || 0)
        });
    }
    return list;
}



// Push a manual refund record into ReturnOrder (COD or fallback path)
async function pushManualRefundRecordToReturn({ returnRequest, orderItems, allocationRows }) {
    // Build item amount map from allocation
    const amountByItemId = {};
    for (const row of allocationRows) {
        amountByItemId[String(row.order_item_id)] = Number(row.net_refund || 0);
    }

    // Build items array for snapshot
    const itemsSnapshot = [];
    for (const item of orderItems) {
        const amount = amountByItemId[String(item._id)] || 0;
        itemsSnapshot.push({
            order_item_id: item._id,
            product_name: item.product_name,
            quantity: item.quantity,
            refund_amount: amount
        });
    }

    // Compute total
    let totalAmount = 0;
    for (const item of itemsSnapshot) {
        totalAmount += Number(item.refund_amount || 0);
    }

    // Append record to ReturnOrder
    const snapshot = {
        refund_id: `MANUAL-${returnRequest._id}-${Date.now()}`,
        gateway: "Other",
        items: itemsSnapshot,
        amount: totalAmount,
        currency: "INR",
        notes: { mode: "MANUAL_OFFLINE" },
        status: "PENDING",
        created_at: new Date()
    };

    returnRequest.refund_gateway_records = Array.isArray(returnRequest.refund_gateway_records)
        ? returnRequest.refund_gateway_records
        : [];
    returnRequest.refund_gateway_records.push(snapshot);
    await returnRequest.save();

    return snapshot;
}



// Trigger PG refund via existing Order routes and also snapshot it in ReturnOrder
async function triggerPrepaidRefundViaExistingAPIs({ req, order, returnRequest, amount, order_item_ids, allocationRows }) {
    // Build base url from request or env
    let baseUrl = process.env.PUBLIC_BASE_URL || getBaseUrlFromRequest(req);
    if (baseUrl.startsWith("http://")) {
        baseUrl = baseUrl.replace("http://", "https://");
    }

    // Pull item names for snapshot
    const namedItems = await getOrderItemsWithNames(order._id, order_item_ids);

    // Prepare endpoint and payload based on gateway
    let gatewayName = "Other";
    let endpointUrl = "";
    let payload = {};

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

    // If no known gateway route, store manual snapshot on ReturnOrder
    if (!endpointUrl) {
        const manual = await pushManualRefundRecordToReturn({
            returnRequest,
            orderItems: namedItems,
            allocationRows
        });
        return { message: "Manual refund recorded", manual_refund: manual };
    }

    // Hit existing Order API
    const response = await axios.post(
        endpointUrl,
        payload,
        { headers: { "Content-Type": "application/json" }, maxRedirects: 0 }
    );
    const body = response.data;

    // Extract generic fields for snapshot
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

    // Build item-level snapshot using allocation map
    const amountByItemId = {};
    for (const row of allocationRows) {
        amountByItemId[String(row.order_item_id)] = Number(row.net_refund || 0);
    }

    const itemsSnapshot = [];
    for (const item of namedItems) {
        const amountForItem = amountByItemId[String(item._id)] || 0;
        itemsSnapshot.push({
            order_item_id: item._id,
            product_name: item.product_name,
            quantity: item.quantity,
            refund_amount: amountForItem
        });
    }

    // Append gateway record inside ReturnOrder
    const record = {
        refund_id: refundId || `${gatewayName}-${returnRequest._id}-${Date.now()}`,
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

    returnRequest.refund_gateway_records = Array.isArray(returnRequest.refund_gateway_records)
        ? returnRequest.refund_gateway_records
        : [];
    returnRequest.refund_gateway_records.push(record);
    await returnRequest.save();

    // Return raw body to controller
    return body;
}




// Main: compute allocations, persist snapshots, then trigger gateway/manual refund
const processQCForReturn = async ({ req, returnRequest }) => {
    // Load order
    const order = await Order.findById(returnRequest.order_id);
    if (!order) {
        throw new Error("Order not found for return request.");
    }

    // Compute breakup with per-item net and per-item discount map
    const breakup = await computeNetPaidBreakup({
        order_id: order._id,
        selected_item_ids: returnRequest.order_item_ids
    });

    // Load selected order items for line totals
    const selectedItems = await OrderItem.find({
        order_id: order._id,
        _id: { $in: returnRequest.order_item_ids }
    }).lean();

    // Prepare allocation rows (line_total, discount_apportioned, net_refund)
    const perItemNet = breakup.perItemNet || {};
    const perItemDiscountMap = breakup.perItemDiscountMap || {};

    const allocationRows = [];
    for (const it of selectedItems) {
        const key = String(it._id);
        const lineTotal = Number(it.total_item_price || 0);
        const discountApportioned = Number(perItemDiscountMap[key] || 0);
        const netRefund = Number(perItemNet[key] || 0);

        allocationRows.push({
            order_item_id: it._id,
            line_total: lineTotal,
            discount_apportioned: discountApportioned,
            net_refund: netRefund
        });
    }

    // Extra components (shipping, cod charge) from breakup
    const shippingRefund = Number(breakup.shippingRefundable || 0);
    const codChargeRefund = Number(breakup.codRefundable || 0);

    // Compute final amount (sum of per-item net + components)
    let finalAmount = 0;
    for (const row of allocationRows) {
        finalAmount += Number(row.net_refund || 0);
    }
    finalAmount += shippingRefund;
    finalAmount += codChargeRefund;

    // Persist snapshots on ReturnOrder
    returnRequest.refund_amount = finalAmount;
    returnRequest.refund_allocation = allocationRows;
    // returnRequest.refund_components = {
    //     shipping_refund: shippingRefund,
    //     cod_charge_refund: codChargeRefund
    // };
    await returnRequest.save();

    // COD -> manual snapshot + return
    if (order.payment_method === "COD") {
        const namedItems = await getOrderItemsWithNames(order._id, returnRequest.order_item_ids);
        const manual = await pushManualRefundRecordToReturn({
            returnRequest,
            orderItems: namedItems,
            allocationRows
        });

        return {
            type: "COD",
            refund_response: {
                message: "Manual refund recorded",
                refund_id: manual.refund_id,
                status: manual.status
            }
        };
    }

    // Online payment -> hit existing order routes and snapshot result
    const paymentGatewayResponse = await triggerPrepaidRefundViaExistingAPIs({
        req,
        order,
        returnRequest,
        amount: finalAmount,
        order_item_ids: returnRequest.order_item_ids,
        allocationRows
    });

    return {
        type: "PG",
        refund_response: paymentGatewayResponse
    };
};

module.exports = {
    processQCForReturn
};
