const Cart = require("../models/Cart");
const CartItem = require("../models/CartItem");
const Product = require("../models/Product");
const AppliedCoupons = require("../models/coupons/AppliedCoupons");
const User = require("../models/User");
const Tax = require("../models/Tax");
const ShippingRate = require("../models/ShippingRate");


// Helper Function to Calculate Total Cart Price
const updateCartTotalPrice = async (cart_id) => {
    const cartItems = await CartItem.find({ cart_id });

    // Base cart total (without shipping)
    const itemsTotal = cartItems.reduce((sum, item) => sum + Number(item.total_item_price || 0), 0);

    // Get latest Active shipping rate
    const shippingRateDoc = await ShippingRate.findOne({ status: "Active" }).sort({ createdAt: -1 });
    const shippingRate = shippingRateDoc ? Number(shippingRateDoc.shipping_rate || 0) : 0;

    // Apply shipping charge if total is < 1000 (same rule as before)
    const shippingCharge = itemsTotal < 1000 ? shippingRate : 0;

    const finalTotal = itemsTotal + shippingCharge;

    // Update Cart with new total and shipping charge
    const updatedCart = await Cart.findByIdAndUpdate(
        cart_id,
        { total_cart_price: finalTotal, shipping_charge: shippingCharge },
        { new: true }
    );

    return updatedCart;
};


// Add Product to Cart (Auto-Create Cart if Not Exists)
const addToCart = async (req, res) => {
    try {
        const { user_id, product_id, variant_id, quantity } = req.body;

        // Find or Create the User's Cart
        let cart = await Cart.findOne({ user_id });
        if (!cart) {
            cart = await Cart.create({ user_id, total_cart_price: 0 });
        }

        // Fetch Product Details
        const product = await Product.findById(product_id);
        if (!product) {
            return res.status(404).json({ message: "Product Not Found" });
        }

        let tax_name = null;
        let percent_of_tax = 0;

        // Fetch tax info from product.tax_id
        if (product.tax_id) {
            const tax = await Tax.findById(product.tax_id);
            if (tax) {
                tax_name = tax.tax_name;
                percent_of_tax = tax.percent_of_tax;
            }
        }

        // Determine Product Price safely
        let price = product.price;

        if (product.product_type === "Variable Product" && variant_id) {
            const selectedVariant = product.product_variants.find(
                (v) => v._id.toString() === variant_id
            );
            if (!selectedVariant) {
                return res.status(400).json({ message: "Selected variant not found" });
            }
            price = selectedVariant.price;
        }

        // Check if item already exists
        const existingCartItem = await CartItem.findOne({
            cart_id: cart._id,
            product_id,
            variant_id
        });

        if (existingCartItem) {
            const newQuantity = existingCartItem.quantity + quantity;

            // Stock availability check
            if (product.product_type === "Simple Product" &&
                newQuantity > product.stock_availability) {
                return res.status(400).json({
                    message: `Only ${product.stock_availability} units of ${product.product_name} are available in stock.`,
                });
            }

            if (product.product_type === "Variable Product" && variant_id) {
                const selectedVariant = product.product_variants.find(
                    (v) => v._id.toString() === variant_id
                );

                if (!selectedVariant) {
                    return res.status(400).json({ message: "Selected variant not found" });
                }

                if (newQuantity > selectedVariant.variant_stock_availability) {
                    return res.status(400).json({
                        message: `Only ${selectedVariant.variant_stock_availability} units of the selected variant are available in stock.`,
                    });
                }
            }

            // Fix: Ensure price is updated before calculating total_item_price
            existingCartItem.price = price;
            existingCartItem.quantity = newQuantity;
            existingCartItem.total_item_price = Number(newQuantity * price);

            await existingCartItem.save();

            const updatedCart = await updateCartTotalPrice(cart._id);

            const user = await User.findById(user_id).select("name email");

            req.io.emit("cartUpdated", {
                message: `${user.name} updated the quantity of ${product.product_name} in their cart.`,
                user_id: user._id,
                user_name: user.name,
                product_id: product._id,
                product_name: product.product_name,
                quantity: existingCartItem.quantity,
                cart_id: cart._id
            });

            return res.status(200).json({
                message: "Cart item quantity updated successfully!",
                data: {
                    cart: updatedCart,
                    cart_item: existingCartItem
                }
            });
        }

        // Add new cart item
        const total_item_price = Number(price * quantity);

        const newCartItem = await CartItem.create({
            cart_id: cart._id,
            product_id,
            variant_id,
            quantity,
            price,
            total_item_price,
            tax_name,
            percent_of_tax
        });

        // Update total_cart_price
        const updatedCart = await updateCartTotalPrice(cart._id);

        // Fetch user details for real-time notification
        const user = await User.findById(user_id).select("name email");

        // Emit Real-Time Notification
        req.io.emit("cartUpdated", {
            message: `${user.name} added ${product.product_name} * ${quantity}.`,
            user_id: user._id,
            user_name: user.name,
            product_id: product._id,
            product_name: product.product_name,
            quantity: quantity,
            cart_id: cart._id
        });

        res.status(200).json({
            message: "Item added to cart successfully!",
            data: {
                cart: updatedCart,
                cart_item: newCartItem
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All User Carts
const getAllUserCarts = async (req, res) => {
    try {
        // Fetch all carts and populate user details along with `total_cart_price`
        const carts = await Cart.find()
            .populate("user_id", "name email")
            .select("_id user_id total_cart_price"); // Include total_cart_price

        // Fetch all Cart Items for all users
        const cartItems = await CartItem.find()
        .populate({
            path: "product_id", // Populate Product Data
            select: "product_name product_type product_variants category_id",
            populate: [
                {
                  path: "category_id",
                  select: "_id name"
                },
                {
                  path: "product_variants.attribute_id",
                  select: "attribute_name attribute_value attribute_image"
                }
              ]
        });

        // ** Format Response for All Carts **
        const formattedCarts = carts.map(cart => {
            // Filter only items related to the current cart
            const userCartItems = cartItems.filter(item => item.cart_id.toString() === cart._id.toString());

            if (!userCartItems.length) {
                return null; // Ignore carts that have no items
            }

            // Format items in the required structure
            const formattedCartItems = userCartItems.map(item => {
                if (!item.product_id) {
                    return null;  // Skip processing this item if product_id is missing
                }

                let selectedVariant = null;

                // If it's a Variable Product, find and include only the selected variant
                if (item.product_id?.product_type === "Variable Product" && item.variant_id) {
                    selectedVariant = item.product_id.product_variants.find(variant =>
                        variant._id.toString() === item.variant_id?.toString()
                    );

                    // Format selected variant to match required structure
                    if (selectedVariant) {
                        selectedVariant = {
                            _id: selectedVariant._id,
                            price: selectedVariant.price,
                            compare_price: selectedVariant.compare_price,
                            variant_status: selectedVariant.variant_status,
                            variant_stock_availability: selectedVariant.variant_stock_availability,
                            sku: selectedVariant.sku,
                            attributes: (selectedVariant.attribute_id || []).map(attr => ({
                                _id: attr._id,
                                attribute_name: attr.attribute_name,
                                attribute_value: attr.attribute_value,
                                attribute_image: attr.attribute_image || null
                            })),
                            image: selectedVariant.image,
                            gallery_image: selectedVariant.gallery_image
                        };
                    }
                }

                return {
                    _id: item._id,
                    cart_id: item.cart_id,
                    quantity: item.quantity,
                    price: item.price,
                    tax_name: item.tax_name || null,
                    percent_of_tax: item.percent_of_tax || 0,
                    variant_id: item.variant_id || undefined,
                    product: {
                        product_id: item.product_id?._id,
                        product_name: item.product_id?.product_name || "Unknown Product",
                        product_type: item.product_id?.product_type,
                        categories: item.product_id?.category_id?.map(cat => ({
                            category_id: cat._id,
                            name: cat.name
                        })) || [],
                        product_variant: selectedVariant || undefined,
                    }
                };
            }).filter(Boolean); // Remove `null` entries from the array

            return {
                cart_id: cart._id,
                user: {
                    _id: cart.user_id?._id,
                    name: cart.user_id?.name || "Unknown User",
                    email: cart.user_id?.email || "Unknown Email"
                },
                createdAt: cart.createdAt,
                updatedAt: cart.updatedAt,
                total_cart_price: cart.total_cart_price,
                items: formattedCartItems
            };
        }).filter(Boolean); // Remove empty carts

        res.status(200).json({
            message: "All user carts fetched successfully!",
            data: formattedCarts
        });

    } catch (error) {
        console.error("Error fetching all user carts:", error);
        return res.status(500).json({ message: error.message });
    }
};




// Get Separate User Cart by User Id (with multiple applied_coupons added)
const getUserCartByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        // Find the Cart
        const cart = await Cart.findOne({ user_id }).populate("user_id", "name email");
        if (!cart) {
            return res.status(404).json({
                message: "Cart not found for this user!"
            });
        }

        // Find all Cart Items
        const cartItems = await CartItem.find({ cart_id: cart._id })
            .populate({
                path: "product_id", // Populate Product Data
                select: "product_name product_type product_variants category_id",
                populate: [
                    {
                        path: "category_id",
                        select: "_id name"
                    },
                    {
                        path: "product_variants.attribute_id",
                        select: "attribute_name attribute_value attribute_image"
                    }
                ]
            });

        // ** Format Response: Include Only Selected Variant & Categories **
        const formattedCartItems = cartItems.map(item => {
            if (!item.product_id) {
                return null;  // Skip processing this item if product_id is missing
            }

            let selectedVariant = null;

            // If it's a Variable Product, find and include only the selected variant
            if (item.product_id?.product_type === "Variable Product" && item.variant_id) {
                selectedVariant = item.product_id.product_variants.find(variant =>
                    variant._id.toString() === item.variant_id?.toString()
                );

                // Format selected variant to match required structure
                if (selectedVariant) {
                    selectedVariant = {
                        _id: selectedVariant._id,
                        price: selectedVariant.price,
                        compare_price: selectedVariant.compare_price,
                        variant_status: selectedVariant.variant_status,
                        variant_stock_availability: selectedVariant.variant_stock_availability,
                        sku: selectedVariant.sku,
                        attributes: (selectedVariant.attribute_id || []).map(attr => ({
                            _id: attr._id,
                            attribute_name: attr.attribute_name,
                            attribute_value: attr.attribute_value,
                            attribute_image: attr.attribute_image || null
                        })),
                        image: selectedVariant.image,
                        gallery_image: selectedVariant.gallery_image
                    };
                }
            }

            return {
                _id: item._id,
                cart_id: item.cart_id,
                quantity: item.quantity,
                price: item.price,
                tax_name: item.tax_name || null,
                percent_of_tax: item.percent_of_tax || 0,
                variant_id: item.variant_id || undefined,
                product: {
                    product_id: item.product_id?._id,
                    product_name: item.product_id?.product_name || "Unknown Product",
                    product_type: item.product_id?.product_type,
                    categories: item.product_id?.category_id?.map(cat => ({
                        category_id: cat._id,
                        name: cat.name
                    })) || [],
                    product_variant: selectedVariant || undefined
                }
            };
        }).filter(Boolean);


        // Fetch applied coupons directly from cart.applied_coupon_id
        const appliedCoupons = await AppliedCoupons.find({
            _id: { $in: cart.applied_coupon_id },
            order_id: null
        }).populate("discount_coupon_id", "discount_category method discount_value");

        const appliedCouponsDetails = appliedCoupons.map(coupon => ({
            _id: coupon._id,
            coupon_type: coupon.coupon_type,
            discount_price: coupon.discount_price,
            discount_coupon: coupon.discount_coupon_id,
            createdAt: coupon.createdAt,
            updatedAt: coupon.updatedAt
        }));


        // Build and send structured response
        res.status(200).json({
            message: "User cart fetched successfully!",
            data: {
                cart,
                items: formattedCartItems,
                applied_coupons: appliedCouponsDetails.length > 0 ? appliedCouponsDetails : null
            }
        });

    } catch (error) {
        console.error("Error fetching user cart:", error);
        return res.status(500).json({ message: error.message });
    }
};




// Update Cart Item Quantity
const updateCartItemById = async (req, res) => {
    try {
        const { quantity } = req.body;
        const { cart_item_id } = req.params;

        const cartItem = await CartItem.findById(cart_item_id);
        if (!cartItem) {
            return res.status(404).json({ message: "Cart item not found!" });
        }

        // Fetch related product
        const product = await Product.findById(cartItem.product_id);
        if (!product) {
            return res.status(404).json({ message: "Product not found for this cart item!" });
        }

        // ----- Stock Availability Validation ------
        if (product.product_type === "Simple Product") {
            if (quantity > product.stock_availability) {
                return res.status(400).json({
                    message: `Only ${product.stock_availability} units of ${product.product_name} are available in stock.`,
                });
            }
        }

        if (product.product_type === "Variable Product" && cartItem.variant_id) {
            const selectedVariant = product.product_variants.find(
                (v) => v._id.toString() === cartItem.variant_id.toString()
            );

            if (!selectedVariant) {
                return res.status(400).json({ message: "Selected variant not found" });
            }

            if (quantity > selectedVariant.variant_stock_availability) {
                return res.status(400).json({
                    message: `Only ${selectedVariant.variant_stock_availability} units of the selected variant are available in stock.`,
                });
            }
        }

        // Update Quantity and Recalculate total_item_price
        cartItem.quantity = quantity;
        cartItem.total_item_price = cartItem.price * quantity;
        await cartItem.save();

        // Update total_cart_price
        const updatedCart = await updateCartTotalPrice(cartItem.cart_id);

         // Remove applied coupons if quantity decreased
        const cart = await Cart.findById(cartItem.cart_id);
        if (cart.applied_coupon_id.length > 0) {
            // Remove coupon references
            await AppliedCoupons.deleteMany({
                _id: { $in: cart.applied_coupon_id },
                order_id: null
            });

            cart.applied_coupon_id = [];
            await cart.save();
        }

        res.status(200).json({
            message: "Cart item quantity updated successfully!",
            data: {
                cart: updatedCart,
                cart_item: cartItem
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Remove Item from Cart by Cart Item ID
const removeCartItemById = async (req, res) => {
    try {
        const { cart_item_id } = req.params;

        // Find and remove the cart item
        const cartItem = await CartItem.findById(cart_item_id);
        if (!cartItem) {
            return res.status(404).json({ message: "Cart item not found!" });
        }

        // Get the related cart
        const cart = await Cart.findById(cartItem.cart_id);
        if (!cart) {
            return res.status(404).json({ message: "Cart not found for this item!" });
        }

        // Fetch all applied coupons for this cart
        const appliedCoupons = await AppliedCoupons.find({
            _id: { $in: cart.applied_coupon_id },
            order_id: null, // Only coupons not attached to any order
        });

        if (appliedCoupons.length > 0) {
            // Remove coupon references from Cart model
            cart.applied_coupon_id = [];
            await cart.save();

            // Delete each applied coupon document
            await AppliedCoupons.deleteMany({
                _id: { $in: appliedCoupons.map(c => c._id) }
            });
        }

        // Delete the cart item
        await CartItem.findByIdAndDelete(cart_item_id);

        // Update total_cart_price
        const updatedCart = await updateCartTotalPrice(cartItem.cart_id);

        res.status(200).json({
            message: "Cart item removed successfully, and all applied coupons have been cleared!",
            data: {
                cart: updatedCart
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Clear Cart by User ID
const clearCartByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        // Find the cart by user ID
        const cart = await Cart.findOne({ user_id });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found for the user!" });
        }

        // Remove all cart items for the user's cart
        await CartItem.deleteMany({ cart_id: cart._id });

        // Reset total_cart_price to 0
        const updatedCart = await Cart.findByIdAndUpdate(cart._id, { total_cart_price: 0 }, { new: true });

        res.status(200).json({
            message: "Cart cleared successfully!",
            data: {
                cart: updatedCart
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



module.exports = {
    addToCart,
    getUserCartByUserId,
    getAllUserCarts,
    updateCartItemById,
    removeCartItemById,
    clearCartByUserId,
}