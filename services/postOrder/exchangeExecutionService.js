// services/postOrder/exchangeExecutionService.js
const Order = require("../../models/Order");
const {
    buildProportionalRefundAllocation,
    getOrderItemsWithNames,
    pushManualRefundRecordToExchange,
    triggerPrepaidRefundForExchange
} = require("./exchangeRefundService");

const { computeOriginalNetPaidSum } = require("./exchangePricingService");


async function executeReplacement({ exchangeRequest, replacement_order_id, external_replacement_reference, difference_settled, settlement_notes }) {
    // const isEqual = Number(exchangeRequest.difference_amount) === 0;
    // if (!isEqual) {
    //     return { error: "Replacement execution requires zero difference." };
    // }

    const hasInternal = !!replacement_order_id;
    const hasExternal = !!external_replacement_reference;
    if (!hasInternal && !hasExternal) {
        return { error: "Provide replacement_order_id or external_replacement_reference." };
    }

    if (settlement_notes && String(settlement_notes).trim().length > 0) {
        exchangeRequest.admin_remark = settlement_notes;
    }

    if (hasInternal) {
        exchangeRequest.replacement_order_id = replacement_order_id;
    }
    if (hasExternal) {
        exchangeRequest.external_replacement_reference = external_replacement_reference;
    }
    if (typeof difference_settled === "boolean") {
        exchangeRequest.difference_settled = difference_settled;
    }

    exchangeRequest.status = "Replacement Created";
    await exchangeRequest.save();

    return { exchangeRequest };
}

async function executeRefund({ req, exchangeRequest, difference_settled, settlement_notes }) {
    const diff = Number(exchangeRequest.difference_amount || 0);

    if (settlement_notes && String(settlement_notes).trim().length > 0) {
        exchangeRequest.admin_remark = settlement_notes;
        await exchangeRequest.save();
    }

    const originalOrder = await Order.findById(exchangeRequest.original_order_id);
    if (!originalOrder) {
        return { error: "Original order not found for refund." };
    }

    let totalRefund = 0;
    let allocationRows = [];

    if (diff < 0) {
        const { totalRefund: tr, allocationRows: ar } = await buildProportionalRefundAllocation({
            order_id: originalOrder._id,
            order_item_ids: exchangeRequest.original_order_item_ids,
            difference_amount: diff
        });
        totalRefund = tr;
        allocationRows = ar;
    } else {
        const originalNet = await computeOriginalNetPaidSum({
            order_id: originalOrder._id,
            selected_item_ids: exchangeRequest.original_order_item_ids
        });
        const { totalRefund: tr, allocationRows: ar } = await buildProportionalRefundAllocation({
            order_id: originalOrder._id,
            order_item_ids: exchangeRequest.original_order_item_ids,
            difference_amount: -Number(originalNet.total || 0)
        });
        totalRefund = tr;
        allocationRows = ar;
    }

    if (totalRefund <= 0 || allocationRows.length === 0) {
        return { error: "Unable to compute proportional refund allocation." };
    }

    exchangeRequest.refund_amount = totalRefund;
    exchangeRequest.refund_allocation = allocationRows;
    await exchangeRequest.save();

    if (originalOrder.payment_method === "COD") {
        const namedItems = await getOrderItemsWithNames(originalOrder._id, exchangeRequest.original_order_item_ids);
        const manual = await pushManualRefundRecordToExchange({
            exchangeRequest,
            orderItems: namedItems,
            allocationRows
        });

        exchangeRequest.status = "Refund Pending";
        if (typeof difference_settled === "boolean") {
            exchangeRequest.difference_settled = difference_settled;
        }
        await exchangeRequest.save();

        return { exchangeRequest, manual_refund: manual };
    }

    const refundOutcome = await triggerPrepaidRefundForExchange({
        req,
        exchangeRequest,
        order: originalOrder,
        amount: totalRefund,
        allocationRows
    });

    const isGatewayFlow = refundOutcome && refundOutcome.type === "PG";
    if (isGatewayFlow) {
        const body = refundOutcome.refund_response;
        const razorStatus = body && body.refund && body.refund.status;
        const razorDone = razorStatus === "processed" || razorStatus === "completed";
        const phonePeState = (body && body.state) || (body && body.details && body.details.state);
        const phonePeDone = phonePeState === "COMPLETED";

        if (razorDone || phonePeDone) {
            exchangeRequest.status = "Exchange Closed";
            if (typeof difference_settled === "boolean") {
                exchangeRequest.difference_settled = difference_settled;
            }
            await exchangeRequest.save();
            return { exchangeRequest, refund_response: body };
        }
    }

    exchangeRequest.status = "Refund Pending";
    if (typeof difference_settled === "boolean") {
        exchangeRequest.difference_settled = difference_settled;
    }
    await exchangeRequest.save();

    return { exchangeRequest };
}

module.exports = {
    executeReplacement,
    executeRefund
};
