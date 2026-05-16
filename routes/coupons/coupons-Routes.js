const express = require("express");
const router = express.Router();
const { 
    getAllCoupons, 
    getAllCouponsBySpecificCollections 
} = require("../../controllers/coupons/coupons-Controller");



// Get all discount coupons from all modules
router.get("/all", getAllCoupons);

// Get all coupons filtered by Specific Collections
router.get("/specific-collections", getAllCouponsBySpecificCollections);

module.exports = router;
