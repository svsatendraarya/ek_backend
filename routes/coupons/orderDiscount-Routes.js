const express = require("express");
const router = express.Router();
const {
    createOrderDiscount,
    getAllOrderDiscounts,
    getOrderDiscountById,
    updateOrderDiscountById,
    deleteOrderDiscountById,
    updateStatusOrderDiscountById,
} = require("../../controllers/coupons/orderDiscount-Controller");

// Order Discount Routes
router.post("/create", createOrderDiscount); // Create Order Discount Coupons
router.get("/all", getAllOrderDiscounts); // Get All Order Discount Coupons
router.get("/:id", getOrderDiscountById); // Get Order Discount Coupons by ID
router.put("/update/:id", updateOrderDiscountById); // Update Order Discount Coupons by ID
router.put("/status/:id", updateStatusOrderDiscountById); // Change coupons status
router.delete("/delete/:id", deleteOrderDiscountById); // Delete Discount by ID

module.exports = router;