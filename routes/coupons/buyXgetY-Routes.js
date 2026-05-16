const express = require("express");
const router = express.Router();

const {
    createBuyXgetYDiscount,
    getAllBuyXgetYDiscounts,
    getBuyXgetYDiscountById,
    updateBuyXgetYDiscountById,
    updateStatusBuyXgetYDiscountById,
    deleteBuyXgetYDiscountById
} = require("../../controllers/coupons/buyXgetY-Controller");



// Buy X Get Y Routes
router.post("/create", createBuyXgetYDiscount);  // Create BuyXgetY Discount
router.get("/all", getAllBuyXgetYDiscounts);    // Get All BuyXgetY Discounts
router.get("/:id", getBuyXgetYDiscountById);   // Get BuyXgetY Discount By ID
router.put("/update/:id", updateBuyXgetYDiscountById);   // Update BuyXgetY Discount By ID
router.put("/status/:id", updateStatusBuyXgetYDiscountById); // Update BuyXgetY Discount Status By ID
router.delete("/delete/:id", deleteBuyXgetYDiscountById);  // Delete BuyXgetY Discount By ID

module.exports = router;
