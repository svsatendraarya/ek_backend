const express = require("express");
const router = express.Router();
const {
    addToWishlist,
    getAllWishlist,
    getWishlistByUserId,
    removeFromWishlistById,
    clearWishlistByUserId
} = require("../controllers/wishlist-Controller");



// Add product to Wishlist
router.post("/", addToWishlist);

// Get all Wishlist Items
router.get("/all", getAllWishlist);

// Get Wishlist by User ID
router.get("/:user_id", getWishlistByUserId);

// Remove a Wishlist Item by ID
router.delete("/:id", removeFromWishlistById);

// Clear Wishlist for a User
router.delete("/clear/:user_id", clearWishlistByUserId);

module.exports = router;
