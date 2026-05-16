const express = require("express");
const router = express.Router();
const {
    applyCouponToCart,
    removeCouponFromCart,
    getAllAppliedCoupons,
    getAllAppliedCouponsByUserId,
} = require("../../controllers/coupons/appliedCoupon-Controller");


// Apply Coupon Route
router.post("/", applyCouponToCart);

// Remove applied coupon from cart
router.delete("/remove", removeCouponFromCart);

// Get All Applied Coupons
router.get("/all/users", getAllAppliedCoupons);

// Get Applied Coupons by User ID
router.get("/all/:user_id", getAllAppliedCouponsByUserId);

module.exports = router;
