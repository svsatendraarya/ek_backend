const express = require("express");
const router = express.Router();
const {
    addToCart,
    getUserCartByUserId,
    getAllUserCarts,
    updateCartItemById,
    removeCartItemById,
    clearCartByUserId,
} = require("../controllers/cart-Controller");



// Cart Routes

// Add product to cart
router.post("/add", addToCart);

// Get cart by user ID
router.get("/user/:user_id", getUserCartByUserId);

// Get all user carts
router.get("/all-users", getAllUserCarts); 

// Update cart item quantity
router.put("/item/update/:cart_item_id", updateCartItemById);

// Remove item from cart
router.delete("/remove/:cart_item_id", removeCartItemById);

// Clear cart by user ID
router.delete("/clear/:user_id", clearCartByUserId);


module.exports = router;
