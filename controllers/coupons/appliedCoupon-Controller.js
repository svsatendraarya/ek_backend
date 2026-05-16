const AppliedCoupons = require("../../models/coupons/AppliedCoupons");
const Cart = require("../../models/Cart");
const CartItem = require("../../models/CartItem");
const Order = require("../../models/Order");
const ProductDiscount = require("../../models/coupons/ProductDiscount");
const OrderDiscount = require("../../models/coupons/OrderDiscount");
const ShippingDiscount = require("../../models/coupons/ShippingDiscount");
const BuyXgetY = require("../../models/coupons/BuyXgetY");



const couponModels = {
    ProductDiscount,
    OrderDiscount,
    ShippingDiscount,
    BuyXgetY
};

// Apply Coupon to Cart (Supports ProductDiscount, OrderDiscount, ShippingDiscount & BuyXgetY)
const applyCouponToCart = async (req, res) => {
    try {
        const { user_id, coupon_type, coupon_id, order_id } = req.body;

        // Validate Coupon Type
        if (!["ProductDiscount", "OrderDiscount", "ShippingDiscount", "BuyXgetY"].includes(coupon_type)) {
            return res.status(400).json({ message: "Invalid coupon type!" });
        }

        // Find the Cart for the user
        const cart = await Cart.findOne({ user_id });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found for this user!" });
        }

        // Check if cart is empty
        if (cart.total_cart_price === 0) {
            return res.status(400).json({ message: "Cannot apply coupon to an empty cart!" });
        }

        // Fetch coupon model based on type and find coupon by ID
        const CouponModel = couponModels[coupon_type];
        const coupon = await CouponModel.findById(coupon_id);
        if (!coupon) {
            return res.status(400).json({ message: "Invalid coupon!" });
        }

        // Check if coupon usage limit has been reached
        if (coupon.used_count >= coupon.max_discount_uses) {
            return res.status(400).json({ message: "This coupon has reached its maximum usage limit!" });
        }

        // Validate correct discount_category against the coupon type
        const validCategories = {
            ProductDiscount: "Product Discount",
            OrderDiscount: "Order Discount",
            ShippingDiscount: "Shipping Discount",
            BuyXgetY: "Buy X Get Y"
        };


        if (validCategories[coupon_type] !== coupon.discount_category) {
            return res.status(400).json({ message: `Invalid coupon category for ${coupon_type}!` });
        }

        // Validate method must be "Discount Code"
        if (coupon.method !== "Discount Code") {
            return res.status(400).json({ message: "Only Discount Code method is allowed!" });
        }

        // Validate coupon status is Active
        if (coupon.discount_coupon_status !== "Active") {
            return res.status(400).json({ message: "Coupon is inactive!" });
        }

        // Check expiry of the coupon
        if (coupon.end_date && new Date(coupon.end_date) < new Date()) {
            return res.status(400).json({ message: "Coupon has expired!" });
        }

        // Check if coupon is already applied on the current cart
        const couponAlreadyApplied = await AppliedCoupons.findOne({
            user_id,
            discount_coupon_id: coupon_id,
            order_id: null
        });
        if (couponAlreadyApplied) {
            return res.status(400).json({ message: "Coupon already applied to this cart!" });
        }

        // Check limit per customer usage
        if (coupon.limit_per_customer) {
            const usedBefore = await AppliedCoupons.findOne({
                user_id,
                discount_coupon_id: coupon_id,
                order_id: { $ne: null }
            });
            if (usedBefore) {
                return res.status(400).json({ message: "Coupon already used in a previous order!" });
            }
        }

        // Check if another BuyXgetY coupon is already applied to prevent multiple BuyXgetY stacking
        if (coupon_type === "BuyXgetY") {
            const existingBuyXgetY = await AppliedCoupons.findOne({
                user_id,
                coupon_type: "BuyXgetY",
                order_id: null
            });
            if (existingBuyXgetY) {
                return res.status(400).json({ message: "Another Buy X Get Y coupon is already applied to this cart!" });
            }
        }

        // Fetch currently applied coupons on this cart
        const appliedCoupons = await AppliedCoupons.find({
            user_id,
            order_id: null
        }).populate("discount_coupon_id").lean();

        // Combination Restrictions
        for (const applied of appliedCoupons) {
            const appliedCoupon = applied.discount_coupon_id;
            if (!appliedCoupon) continue;

            const appliedType = applied.coupon_type;
            const applyingType = coupon_type;

            // Prevent applying same-type coupons where not allowed
            if (appliedType === applyingType) {
                if (applyingType === "OrderDiscount") {
                    return res.status(400).json({
                        message: "Another Order Discount coupon is already applied to this cart!"
                    });
                }
                if (applyingType === "ShippingDiscount") {
                    return res.status(400).json({
                        message: "Another Shipping Discount coupon is already applied to this cart!"
                    });
                }
                if (applyingType === "BuyXgetY") {
                    return res.status(400).json({
                        message: "Another Buy X Get Y coupon is already applied to this cart!"
                    });
                }
                if (applyingType === "ProductDiscount") {
                    const canCombine =
                        (appliedCoupon.combinations?.can_combine_with_product_discounts === true) ||
                        (coupon.combinations?.can_combine_with_product_discounts === true);
                    if (!canCombine) {
                        return res.status(400).json({
                            message: "This Product Discount coupon cannot be combined with the existing Product Discount coupon!"
                        });
                    }
                }
            }

            // Check cross-type combinations based on your schema's combination fields

            // If either applied or applying is OrderDiscount, allow only if can_combine_with_order_discounts is true
            if (appliedType === "OrderDiscount" || applyingType === "OrderDiscount") {
                const canCombine =
                    (appliedCoupon.combinations?.can_combine_with_order_discounts === true) ||
                    (coupon.combinations?.can_combine_with_order_discounts === true);
                if (!canCombine) {
                    return res.status(400).json({
                        message: "This coupon cannot be combined with the existing Order Discount coupon!"
                    });
                }
            }

            // If either applied or applying is ShippingDiscount, allow only if can_combine_with_shipping_discounts is true
            if (appliedType === "ShippingDiscount" || applyingType === "ShippingDiscount") {
                const canCombine =
                    (appliedCoupon.combinations?.can_combine_with_shipping_discounts === true) ||
                    (coupon.combinations?.can_combine_with_shipping_discounts === true);
                if (!canCombine) {
                    return res.status(400).json({
                        message: "This coupon cannot be combined with the existing Shipping Discount coupon!"
                    });
                }
            }

            // If either applied or applying is ProductDiscount, allow only if can_combine_with_product_discounts is true
            if (appliedType === "ProductDiscount" || applyingType === "ProductDiscount") {
                const canCombine =
                    (appliedCoupon.combinations?.can_combine_with_product_discounts === true) ||
                    (coupon.combinations?.can_combine_with_product_discounts === true);
                if (!canCombine) {
                    return res.status(400).json({
                        message: "This coupon cannot be combined with the existing Product Discount coupon!"
                    });
                }
            }

            // If either applied or applying is BuyXgetY, allow only if any can_combine_with_* field is true
            if (appliedType === "BuyXgetY" || applyingType === "BuyXgetY") {
                if (appliedType === "BuyXgetY" && applyingType === "BuyXgetY") {
                    return res.status(400).json({
                        message: "Another Buy X Get Y coupon is already applied to this cart!"
                    });
                }
                const canCombine =
                    (appliedCoupon.combinations?.can_combine_with_product_discounts === true) ||
                    (appliedCoupon.combinations?.can_combine_with_order_discounts === true) ||
                    (appliedCoupon.combinations?.can_combine_with_shipping_discounts === true) ||
                    (coupon.combinations?.can_combine_with_product_discounts === true) ||
                    (coupon.combinations?.can_combine_with_order_discounts === true) ||
                    (coupon.combinations?.can_combine_with_shipping_discounts === true);
                if (!canCombine) {
                    return res.status(400).json({
                        message: "This coupon cannot be combined with the existing Buy X Get Y coupon!"
                    });
                }
            }
        }


        let totalDiscount = 0;

        // Fetch cart items with product, category, subcategory populated
        const cartItems = await CartItem.find({ cart_id: cart._id })
            .populate({
                path: "product_id",
                select: "product_name price product_type product_variants category_id sub_category_id",
                populate: {
                    path: "product_variants.attribute_id",
                    select: "attribute_name attribute_value"
                }
            });

        // BuyXgetY Logic
        if (coupon_type === "BuyXgetY") {
            let isBuyConditionMet = false;

            // Check buy condition
            if (coupon.buy_condition === "Minimum quantity of items") {
                let qualifyingQty = 0;

                for (const item of cartItems) {
                    const itemCategories = [
                        ...(item.product_id.category_id || []).map(id => id.toString()),
                        ...(item.product_id.sub_category_id || []).map(id => id.toString())
                    ];

                    const isInBuyCollection = itemCategories.some(cat =>
                        coupon.buy_collections.map(id => id.toString()).includes(cat)
                    );

                    if (isInBuyCollection) {
                        qualifyingQty += item.quantity;
                    }
                }

                if (qualifyingQty >= coupon.buy_quantity) {
                    isBuyConditionMet = true;
                }
            }

            // Check buy condition: purchase amount
            if (coupon.buy_condition === "Minimum purchase amount") {
                let qualifyingAmount = 0;

                for (const item of cartItems) {
                    const itemCategories = [
                        ...(item.product_id.category_id || []).map(id => id.toString()),
                        ...(item.product_id.sub_category_id || []).map(id => id.toString())
                    ];

                    const isInBuyCollection = itemCategories.some(cat =>
                        coupon.buy_collections.map(id => id.toString()).includes(cat)
                    );

                    if (isInBuyCollection) {
                        qualifyingAmount += item.price * item.quantity;
                    }
                }

                if (qualifyingAmount >= coupon.buy_amount) {
                    isBuyConditionMet = true;
                }
            }

            // If buy condition is not satisfied
            if (!isBuyConditionMet) {
                return res.status(400).json({
                    message: "Buy conditions not met for Buy X Get Y discount!"
                });
            }

            let isMatched = false;

            // Fetch eligible items for Get condition
            const getEligibleItems = cartItems
                .filter(item => {
                    if (!item.product_id) return false;

                    const itemCategories = [
                        ...(item.product_id.category_id || []).map(id => id.toString()),
                        ...(item.product_id.sub_category_id || []).map(id => id.toString())
                    ];

                    return itemCategories.some(cat =>
                        coupon.get_collections.map(id => id.toString()).includes(cat)
                    );
                })
                .sort((a, b) => a.price - b.price); // sort by lowest price

            // Use max_uses_per_order and get_quantity
            const itemsToDiscount = Math.min(
                coupon.get_quantity,
                coupon.max_uses_per_order,
                getEligibleItems.length
            );

            let appliedCount = 0;

            for (const item of getEligibleItems) {
                if (appliedCount >= itemsToDiscount) break;

                if (!item.product_id) continue;

                let discountAmount = 0;
                const freeQty = Math.min(item.quantity, 1); // max 1 unit per item

                if (coupon.get_discount_type === "Percentage") {
                    discountAmount = (item.price * freeQty) * (coupon.get_discount_value / 100);
                }

                if (coupon.get_discount_type === "Fixed") {
                    discountAmount = Math.min(coupon.get_discount_value * freeQty, item.price * freeQty);
                }

                if (coupon.get_discount_type === "Free") {
                    discountAmount = item.price * freeQty;
                }

                totalDiscount += discountAmount;
                appliedCount += 1;
                isMatched = true;
            }

            if (!isMatched) {
                return res.status(400).json({
                    message: "No matching products/collections found for this Buy X Get Y coupon!"
                });
            }
        }

        // ProductDiscount Logic
        if (coupon_type === "ProductDiscount") {
            let isMatched = false;
            if (coupon.applies_to === "Specific Products") {
                const applicableProducts = coupon.applicable_products.map(id => id.toString());
                for (const item of cartItems) {
                    if (!item.product_id) continue;
                    if (applicableProducts.includes(item.product_id._id.toString())) {
                        const discountAmount = (coupon.discount_type === "Percentage")
                            ? (item.price * item.quantity * coupon.discount_value) / 100
                            : Math.min(coupon.discount_value, item.price * item.quantity);
                        totalDiscount += discountAmount;
                        isMatched = true; // <-- MATCH FOUND

                        if (coupon.once_per_order) break; 
                    }
                }
            }

            if (coupon.applies_to === "Specific Collections") {
                const applicableCollections = coupon.applicable_collections.map(id => id.toString());
                for (const item of cartItems) {
                    if (!item.product_id) continue;
                    const productCategories = [
                        ...(item.product_id.category_id || []).map(id => id.toString()),
                        ...(item.product_id.sub_category_id || []).map(id => id.toString())
                    ];
                    if (productCategories.some(catId => applicableCollections.includes(catId))) {
                        const discountAmount = (coupon.discount_type === "Percentage")
                            ? (item.price * item.quantity * coupon.discount_value) / 100
                            : Math.min(coupon.discount_value, item.price * item.quantity);
                        totalDiscount += discountAmount;
                        isMatched = true; // <-- MATCH FOUND

                        if (coupon.once_per_order) break;
                    }
                }
            }

            // If no product/collection matched, stop here and return error
            if (!isMatched) {
                return res.status(400).json({
                    message: "No matching products or collections found for this Product Discount coupon!"
                });
            }
        }

        // OrderDiscount Logic
        if (coupon_type === "OrderDiscount") {
            totalDiscount = (coupon.discount_type === "Percentage")
                ? (cart.total_cart_price * coupon.discount_value) / 100
                : Math.min(coupon.discount_value, cart.total_cart_price);
        }

        // ShippingDiscount Logic (future placeholder)
        if (coupon_type === "ShippingDiscount") {
            totalDiscount = 0;
        }

        // Adjust cart price based on calculated discount
        totalDiscount = Math.min(totalDiscount, cart.total_cart_price);
        cart.total_cart_price = Math.max(cart.total_cart_price - totalDiscount, 0);
        await cart.save();

        // Save applied coupon
        const appliedCoupon = new AppliedCoupons({
            user_id,
            order_id: null,
            discount_coupon_id: coupon_id,
            coupon_type,
            discount_price: totalDiscount
        });

        // Save applied coupon record in DB
        await appliedCoupon.save();

        if (!cart.applied_coupon_id.includes(appliedCoupon._id)) {
            cart.applied_coupon_id.push(appliedCoupon._id);
            await cart.save();
        }

        // Increment used count on the coupon
        coupon.used_count += 1;
        await coupon.save();

        // Return success response
        return res.status(200).json({
            message: `${coupon_type} coupon applied successfully!`,
            discount_applied: totalDiscount,
            total_cart_price: cart.total_cart_price
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Remove Coupon from Cart
const removeCouponFromCart = async (req, res) => {
    try {
        const { user_id, applied_coupon_id } = req.body;

        // Validate parameters
        if (!user_id || !applied_coupon_id) {
            return res.status(400).json({ message: "User ID and Applied Coupon ID are required!" });
        }

        // Find the cart for the user
        const cart = await Cart.findOne({ user_id });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found for this user!" });
        }

        // Find the applied coupon
        const appliedCoupon = await AppliedCoupons.findById(applied_coupon_id);
        if (!appliedCoupon) {
            return res.status(404).json({ message: "Applied coupon not found!" });
        }

        // Ensure coupon belongs to this user and is not already attached to an order
        if (appliedCoupon.user_id.toString() !== user_id || appliedCoupon.order_id) {
            return res.status(400).json({ message: "Invalid coupon removal attempt!" });
        }

        // Add back the discount to the cart total_cart_price
        cart.total_cart_price += appliedCoupon.discount_price;
        await cart.save();

        // Remove applied coupon reference from cart
        cart.applied_coupon_id = cart.applied_coupon_id.filter(
            id => id.toString() !== applied_coupon_id.toString()
        );
        await cart.save();

        // Delete the applied coupon document
        await AppliedCoupons.findByIdAndDelete(applied_coupon_id);

        return res.status(200).json({
            message: "Coupon removed successfully from cart!",
            total_cart_price: cart.total_cart_price
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Applied Coupons
const getAllAppliedCoupons = async (req, res) => {
    try {
        const appliedCoupons = await AppliedCoupons.find()
            .populate("user_id", "name email") // Populate user details
            .populate("order_id", "order_number") // Populate order details
            .populate("discount_coupon_id", "discount_category method discount_value")
            .lean(); // Convert to plain JS objects

        if (appliedCoupons.length === 0) {
            return res.status(404).json({ message: "No applied coupons found!" });
        }

        // **Manually define the field order**
        const transformedCoupons = appliedCoupons.map(coupon => ({
            _id: coupon._id,
            user: coupon.user_id,  // Rename user_id to user
            order: coupon.order_id,  // Rename order_id to order
            discount_coupons: coupon.discount_coupon_id,  // Rename discount_coupon_id to discount_coupons
            coupon_type: coupon.coupon_type,
            discount_price: coupon.discount_price,
            createdAt: coupon.createdAt,
            updatedAt: coupon.updatedAt
        }));

        res.status(200).json({
            message: "All applied coupons retrieved successfully!",
            data: transformedCoupons
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Applied Coupons by User ID
const getAllAppliedCouponsByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        const appliedCoupons = await AppliedCoupons.find({ user_id })
            .populate("user_id", "name email") // Populate user details
            .populate("order_id", "order_number") // Populate order details
            .populate("discount_coupon_id", "discount_category method discount_value")
            .lean(); // Convert to plain JS objects

        if (appliedCoupons.length === 0) {
            return res.status(404).json({ message: "No applied coupons found for this user!" });
        }

        // **Manually define the field order**
        const transformedCoupons = appliedCoupons.map(coupon => ({
            _id: coupon._id,
            user: coupon.user_id,  // Rename user_id to user
            order: coupon.order_id,  // Rename order_id to order
            discount_coupons: coupon.discount_coupon_id,  // Rename discount_coupon_id to discount_coupons
            coupon_type: coupon.coupon_type,
            discount_price: coupon.discount_price,
            createdAt: coupon.createdAt,
            updatedAt: coupon.updatedAt
        }));

        res.status(200).json({
            message: "Applied coupons retrieved successfully for the user!",
            data: transformedCoupons
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



module.exports = {
    applyCouponToCart,
    removeCouponFromCart,
    getAllAppliedCoupons,
    getAllAppliedCouponsByUserId,
};
