// services/postOrder/exchangePricingService.js

const Product = require("../../models/Product");
const { getUnitPriceForProduct } = require("./exchangeHelper");
const { computeNetPaidBreakup } = require("../pricing/discountAllocator");

// Sum original items' net paid (after discounts allocation)
async function computeOriginalNetPaidSum({ order_id, selected_item_ids }) {
    // Discount allocator se per-item net paid map nikalte hain
    const breakup = await computeNetPaidBreakup({
        order_id,
        selected_item_ids
    });

    // Selected items ke liye net refundable sum add karte hain
    let sum = 0;
    for (const orderItemId of selected_item_ids) {
        const key = String(orderItemId);
        const netValue = Number((breakup.perItemNet || {})[key] || 0);
        sum += netValue;
    }

    return {
        total: sum,
        perItemNet: breakup.perItemNet || {}
    };
}

// Build replacement cart pricing snapshot + total
async function computeReplacementCartTotal({ replacement_order_items }) {
    // Har replacement line ke liye product find karke unit price nikalna, line_total banani
    const snapshot = [];
    let total = 0;

    for (const line of replacement_order_items) {
        const productId = line.product_id;
        const variantId = line.variant_id || null;
        const quantity = Number(line.quantity || 0);

        const productDoc = await Product.findById(productId)
            .select("product_name product_type price product_variants")
            .lean();

        const unitPrice = getUnitPriceForProduct(productDoc, variantId);
        const lineTotal = unitPrice * quantity;

        snapshot.push({
            product_id: productId,
            variant_id: variantId || null,
            product_name: productDoc ? productDoc.product_name : null,
            quantity,
            unit_price: unitPrice,
            line_total: lineTotal
        });

        total += lineTotal;
    }

    return {
        total,
        snapshot
    };
}

module.exports = {
    computeOriginalNetPaidSum,
    computeReplacementCartTotal
};
