const Wishlist = require("../models/Wishlist");
const User = require("../models/User");
const Product = require("../models/Product");




// Create Wishlist Item with Validation
const addToWishlist = async (req, res) => {
    try {
        const { user_id, product_id, variant_id } = req.body;

        if (!user_id || !product_id) {
            return res.status(400).json({ message: "User ID and Product ID are required" });
        }

        // Validate User Existence
        const userExists = await User.findById(user_id);
        if (!userExists) {
            return res.status(404).json({ message: "User not found" });
        }

        // Validate Product Existence
        const product = await Product.findById(product_id);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Determine if the product is Simple or Variable
        const isVariableProduct = product.product_type === "Variable Product";

        if (isVariableProduct && !variant_id) {
            return res.status(400).json({ message: "Variant ID is required for Variable Products" });
        }

        if (!isVariableProduct && variant_id) {
            return res.status(400).json({ message: "Variant ID should not be provided for Simple Products" });
        }

        // Check if variant exists for Variable Product
        if (isVariableProduct) {
            const variantExists = product.product_variants.some(
                variant => variant._id.toString() === variant_id
            );
            if (!variantExists) {
                return res.status(404).json({ message: "Variant not found for this product" });
            }
        }

        // Duplicate Check
        const existingWishlistItem = isVariableProduct
            ? await Wishlist.findOne({ user_id, variant_id })
            : await Wishlist.findOne({ user_id, product_id });

        if (existingWishlistItem) {
            return res.status(400).json({ message: "Product is already in the wishlist" });
        }

        // Create new wishlist item
        const wishlistItem = await Wishlist.create({ user_id, product_id, variant_id });

        // Emit Real-Time Notification
        req.io.emit("wishlistUpdate", `WISHLIST ${userExists.name} added ${product.product_name}`);

        res.status(201).json({
            message: "Product added to wishlist successfully",
            data: wishlistItem
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get All Wishlist Items
const getAllWishlist = async (req, res) => {
    try {
        const wishlistItems = await Wishlist.find()
            .populate("user_id", "name email") 
            .populate("product_id", "product_name price image") 
            .populate("variant_id", "price compare_price sku"); 

        res.status(200).json({
            message: "All wishlist items fetched successfully",
            data: wishlistItems
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Wishlist by User ID
const getWishlistByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        const userExists = await User.findById(user_id);
        if (!userExists) {
            return res.status(404).json({ message: "User not found" });
        }

        const wishlistItems = await Wishlist.find({ user_id })
            .populate("product_id", "product_name price image") 
            .populate("variant_id", "price compare_price sku"); 

        if (wishlistItems.length === 0) {
            return res.status(200).json({ message: "Wishlist is empty" });
        }

        res.status(200).json({
            message: "Wishlist fetched successfully",
            data: wishlistItems
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Remove Item from Wishlist
const removeFromWishlistById = async (req, res) => {
    try {
        const { id } = req.params; // Wishlist Item ID

        const deletedItem = await Wishlist.findByIdAndDelete(id);
        if (!deletedItem) {
            return res.status(404).json({ message: "Wishlist item not found" });
        }

        // Send response
        res.status(200).json({
            message: "Wishlist item removed successfully",
            data: deletedItem
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Clear Wishlist for a User
const clearWishlistByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        const userExists = await User.findById(user_id);
        if (!userExists) {
            return res.status(404).json({ message: "User not found" });
        }

        const deletedItems = await Wishlist.deleteMany({ user_id });
        if (deletedItems.deletedCount === 0) {
            return res.status(404).json({ message: "Wishlist is empty" });
        }

        // Send response
        res.status(200).json({
            message: "Wishlist cleared successfully",
            data: deletedItems
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



module.exports = {
    addToWishlist,
    getAllWishlist,
    getWishlistByUserId,
    removeFromWishlistById,
    clearWishlistByUserId
};
