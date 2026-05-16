const express = require("express");
const router = express.Router();
const {
    createProductDiscount,
    getAllProductDiscounts,
    getProductDiscountById,
    updateProductDiscountById,
    deleteProductDiscountById,
    updateStatusProductDiscountById,
} = require("../../controllers/coupons/productDiscount-Controller");

// Discount Routes
router.post("/create", createProductDiscount); // Create Product Discount Coupons
router.get("/all", getAllProductDiscounts); // Get All Product Discount Coupons
router.get("/:id", getProductDiscountById); // Get Product Discount Coupons by ID
router.put("/update/:id", updateProductDiscountById); // Update Product Discount Coupons by ID
router.put("/status/:id", updateStatusProductDiscountById); // Change coupons status
router.delete("/delete/:id", deleteProductDiscountById); // Delete Discount by ID

module.exports = router;
