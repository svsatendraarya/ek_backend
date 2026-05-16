const express = require("express");
const router = express.Router();
const {
    createShippingDiscount,
    getAllShippingDiscounts,
    getShippingDiscountById,
    updateShippingDiscountById,
    updateStatusShippingDiscountById,
    deleteShippingDiscountById,
} = require("../../controllers/coupons/shippingDiscount-Controller");



// Shipping Discount Routes
router.post("/create", createShippingDiscount); // Create Shipping Discount
router.get("/all", getAllShippingDiscounts); // Get All Shipping Discounts
router.get("/:id", getShippingDiscountById); // Get Shipping Discount by ID
router.put("/update/:id", updateShippingDiscountById); // Update Shipping Discount by ID
router.put("/status/:id", updateStatusShippingDiscountById); // Change discount status
router.delete("/delete/:id", deleteShippingDiscountById); // Delete Shipping Discount by ID

module.exports = router;
