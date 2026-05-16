// services/pricing/discountAllocator.js

const AppliedCoupons = require("../../models/coupons/AppliedCoupons");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Product = require("../../models/Product");

// Policy Flags (Adjust as needed)
// REFUND_SHIPPING_IF_ALL_ITEMS_RETURNED: refund shipping only when all items are returned
// REFUND_COD_CHARGE: refund COD charge or not
const POLICY = {
    REFUND_SHIPPING_IF_ALL_ITEMS_RETURNED: true,
    REFUND_COD_CHARGE: false,
};

// Build enriched order items with product/category info for collection checks
async function hydrateOrderItems(orderItems) {
    const productIds = orderItems
        .map((orderItem) => orderItem.product_id)
        .filter(Boolean)
        .map((productId) => productId.toString());

    const products = await Product.find({ _id: { $in: productIds } })
        .select("category_id sub_category_id product_type product_variants")
        .lean();

    const productById = {};
    for (const product of products) {
        productById[product._id.toString()] = product;
    }

    const hydrated = [];
    for (const orderItem of orderItems) {
        const product = orderItem.product_id ? productById[orderItem.product_id.toString()] : null;

        // Merge category and subcategory ids into a flat list of string ids
        const categoryIds = [];
        if (product && Array.isArray(product.category_id)) {
            for (const categoryId of product.category_id) {
                categoryIds.push(String(categoryId));
            }
        }
        if (product && Array.isArray(product.sub_category_id)) {
            for (const subCategoryId of product.sub_category_id) {
                categoryIds.push(String(subCategoryId));
            }
        }

        hydrated.push({
            ...orderItem,
            __categories: categoryIds,
            __product: product,
        });
    }

    return hydrated;
}

// Increment a key in a numeric map in a safe manner
function incrementMap(mapObject, key, amount) {
    if (!mapObject[key]) {
        mapObject[key] = 0;
    }
    mapObject[key] += (Number(amount) || 0);
}

// Restrict a discount within [0, lineTotal]
function clampDiscount(lineTotal, discountValue) {
    if (discountValue < 0) {
        return 0;
    }
    if (discountValue > lineTotal) {
        return lineTotal;
    }
    return discountValue;
}

// Check whether an item belongs to any of the given collection/category ids
function isItemInCollections(hydratedItem, collectionIds) {
    const collectionIdSet = new Set((collectionIds || []).map(String));

    for (const collectionId of (hydratedItem.__categories || [])) {
        if (collectionIdSet.has(collectionId)) {
            return true;
        }
    }
    return false;
}

// Distribute an order-level discount proportionally across all items
function allocateOrderDiscount(appliedCouponDoc, hydratedItems, perItemDiscountMap) {
    const orderLevelDiscount = Number(appliedCouponDoc.discount_price || 0);
    if (orderLevelDiscount <= 0) {
        return;
    }

    const totalLines = hydratedItems.reduce(
        (sum, hydratedItem) => sum + Number(hydratedItem.total_item_price || 0),
        0
    );
    if (totalLines <= 0) {
        return;
    }

    for (const hydratedItem of hydratedItems) {
        const lineTotal = Number(hydratedItem.total_item_price || 0);
        const proportionalShare = (lineTotal / totalLines) * orderLevelDiscount;
        const safeShare = clampDiscount(lineTotal, proportionalShare);
        incrementMap(perItemDiscountMap, hydratedItem._id.toString(), safeShare);
    }
}

// Distribute a product-level discount over eligible items
// If once_per_order is true, map full discount to the lowest-value eligible line
function allocateProductDiscount(appliedCouponDoc, hydratedItems, perItemDiscountMap, couponMeta) {
    const productLevelDiscount = Number(appliedCouponDoc.discount_price || 0);
    if (productLevelDiscount <= 0) {
        return;
    }

    let eligibleItems = hydratedItems;

    // Filter by specific products
    const appliesTo = couponMeta && couponMeta.applies_to ? couponMeta.applies_to : null;
    if (appliesTo === "Specific Products") {
        const eligibleProductIds = new Set((couponMeta.applicable_products || []).map((value) => String(value)));
        eligibleItems = hydratedItems.filter((hydratedItem) => {
            return hydratedItem.product_id && eligibleProductIds.has(String(hydratedItem.product_id));
        });
    }

    // Filter by specific collections
    if (appliesTo === "Specific Collections") {
        const applicableCollections = couponMeta.applicable_collections || [];
        eligibleItems = hydratedItems.filter((hydratedItem) => {
            return isItemInCollections(hydratedItem, applicableCollections);
        });
    }

    if (eligibleItems.length === 0) {
        return;
    }

    // Once-per-order → apply entire discount to the lowest-value eligible item
    const oncePerOrder = Boolean(couponMeta && couponMeta.once_per_order);
    if (oncePerOrder === true) {
        const sortedByLine = [...eligibleItems].sort(
            (a, b) => Number(a.total_item_price || 0) - Number(b.total_item_price || 0)
        );
        const targetItem = sortedByLine[0];
        const targetLineTotal = Number(targetItem.total_item_price || 0);
        const safeDiscount = clampDiscount(targetLineTotal, productLevelDiscount);
        incrementMap(perItemDiscountMap, targetItem._id.toString(), safeDiscount);
        return;
    }

    // Proportional allocation across eligible items
    const totalEligibleLines = eligibleItems.reduce(
        (sum, hydratedItem) => sum + Number(hydratedItem.total_item_price || 0),
        0
    );
    if (totalEligibleLines <= 0) {
        return;
    }

    for (const hydratedItem of eligibleItems) {
        const lineTotal = Number(hydratedItem.total_item_price || 0);
        const proportionalShare = (lineTotal / totalEligibleLines) * productLevelDiscount;
        const safeShare = clampDiscount(lineTotal, proportionalShare);
        incrementMap(perItemDiscountMap, hydratedItem._id.toString(), safeShare);
    }
}

// Allocate Buy X Get Y to the cheapest eligible "get" items up to quantity/uses cap
// Respect the coupon document's discount_price as a global cap when present
function allocateBuyXgetY(appliedCouponDoc, hydratedItems, perItemDiscountMap, couponMeta) {
    const getCollections = couponMeta && couponMeta.get_collections ? couponMeta.get_collections : [];
    const getEligibleItemsUnsorted = hydratedItems.filter((hydratedItem) => {
        return isItemInCollections(hydratedItem, getCollections);
    });

    if (getEligibleItemsUnsorted.length === 0) {
        return;
    }

    const getEligibleItems = [...getEligibleItemsUnsorted].sort(
        (a, b) => Number(a.price || 0) - Number(b.price || 0)
    );

    const getQuantity = Number(couponMeta && couponMeta.get_quantity ? couponMeta.get_quantity : 0);
    const maxUsesPerOrder = Number(couponMeta && couponMeta.max_uses_per_order ? couponMeta.max_uses_per_order : Infinity);
    const maxDiscountableItems = Math.min(getQuantity, maxUsesPerOrder, getEligibleItems.length);
    if (maxDiscountableItems <= 0) {
        return;
    }

    const globalDiscountCap = Number(appliedCouponDoc.discount_price || 0) || Infinity;
    let totalAllocatedSoFar = 0;

    for (let index = 0; index < maxDiscountableItems; index++) {
        const targetItem = getEligibleItems[index];

        // Buy X Get Y applies to at most 1 unit per eligible line
        const oneUnit = Math.min(Number(targetItem.quantity || 0), 1);

        // Upper bound per line is the line total
        const lineCap = Number(targetItem.total_item_price || 0);

        // Discount type and value
        const discountType = couponMeta && couponMeta.get_discount_type ? couponMeta.get_discount_type : null;
        const discountValueRaw = Number(couponMeta && couponMeta.get_discount_value ? couponMeta.get_discount_value : 0);

        // Compute raw discount for this line
        let computedDiscount = 0;

        if (discountType === "Percentage") {
            computedDiscount = Number(targetItem.price || 0) * oneUnit * (discountValueRaw / 100);
        }
        if (discountType === "Fixed") {
            const maxByPrice = Number(targetItem.price || 0) * oneUnit;
            const fixedAmount = discountValueRaw * oneUnit;
            computedDiscount = Math.min(fixedAmount, maxByPrice);
        }
        if (discountType === "Free") {
            computedDiscount = Number(targetItem.price || 0) * oneUnit;
        }

        // Enforce per-line cap
        const safeLineDiscount = clampDiscount(lineCap, computedDiscount);

        // Respect the coupon document level cap
        const remainingCap = globalDiscountCap - totalAllocatedSoFar;
        if (remainingCap <= 0) {
            return;
        }

        const boundedByCap = safeLineDiscount > remainingCap ? remainingCap : safeLineDiscount;
        if (boundedByCap <= 0) {
            continue;
        }

        totalAllocatedSoFar += boundedByCap;
        incrementMap(perItemDiscountMap, targetItem._id.toString(), boundedByCap);

        if (totalAllocatedSoFar >= globalDiscountCap) {
            return;
        }
    }
}

// Compute per-item net paid after discounts, and refundable shipping/COD per policy
async function computeNetPaidBreakup({ order_id, selected_item_ids = null }) {
    const orderDoc = await Order.findById(order_id).lean();
    if (!orderDoc) {
        throw new Error("Order not found.");
    }

    const allOrderItems = await OrderItem.find({ order_id }).lean();
    const hydratedItems = await hydrateOrderItems(allOrderItems);

    // Build a quick lookup set of selected items (if provided)
    let selectedIdSet = null;
    if (Array.isArray(selected_item_ids)) {
        selectedIdSet = new Set(selected_item_ids.map(String));
    }

    // Load applied coupons for this order
    const appliedCoupons = await AppliedCoupons.find({ order_id })
        .populate("discount_coupon_id")
        .lean();

    // Accumulator for discount mapped per item
    const perItemDiscountMap = {};

    // Apply coupons one-by-one
    for (const appliedCoupon of appliedCoupons) {
        const couponType = appliedCoupon.coupon_type;
        const couponMeta = appliedCoupon.discount_coupon_id || {};

        if (couponType === "OrderDiscount") {
            allocateOrderDiscount(appliedCoupon, hydratedItems, perItemDiscountMap);
        }

        if (couponType === "ProductDiscount") {
            allocateProductDiscount(appliedCoupon, hydratedItems, perItemDiscountMap, {
                applies_to: couponMeta.applies_to,
                applicable_products: couponMeta.applicable_products,
                applicable_collections: couponMeta.applicable_collections,
                once_per_order: couponMeta.once_per_order,
            });
        }

        if (couponType === "BuyXgetY") {
            allocateBuyXgetY(appliedCoupon, hydratedItems, perItemDiscountMap, {
                get_collections: couponMeta.get_collections,
                get_quantity: couponMeta.get_quantity,
                max_uses_per_order: couponMeta.max_uses_per_order,
                get_discount_type: couponMeta.get_discount_type,
                get_discount_value: couponMeta.get_discount_value,
            });
        }

        // Shipping discount is not mapped to items; shipping refund policy handled below.
    }

    // Build per-item net paid map after allocation
    const perItemNet = {};
    for (const hydratedItem of hydratedItems) {
        const lineTotal = Number(hydratedItem.total_item_price || 0);
        const allocatedDiscount = Number(perItemDiscountMap[hydratedItem._id.toString()] || 0);
        const netPaid = Math.max(0, lineTotal - allocatedDiscount);
        perItemNet[hydratedItem._id.toString()] = netPaid;
    }

    // Shipping refund policy
    let shippingRefundable = 0;
    if (POLICY.REFUND_SHIPPING_IF_ALL_ITEMS_RETURNED === true) {
        const hasSelected = Boolean(selectedIdSet);
        const hasAnyItems = hydratedItems.length > 0;

        let allReturned = false;
        if (hasSelected && hasAnyItems) {
            allReturned = hydratedItems.every((hydratedItem) => selectedIdSet.has(String(hydratedItem._id)));
        }

        // Refund shipping only if all items are returned
        if (allReturned === true) {
            shippingRefundable = Number(orderDoc.shipping_charge || 0);
        }
    }

    // COD charge refund policy
    let codRefundable = 0;
    if (POLICY.REFUND_COD_CHARGE === true) {
        codRefundable = Number(orderDoc.cod_charge || 0);
    }

    return {
        perItemNet,
        shippingRefundable,
        codRefundable,
        perItemDiscountMap,
    };
}

module.exports = {
    computeNetPaidBreakup,
};
