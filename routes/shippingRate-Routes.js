const express = require("express");
const router = express.Router();
const {
    createShippingRate,
    getAllShippingRates,
    getShippingRateById,
    updateShippingRateById,
    deleteShippingRateById
} = require("../controllers/shippingRate-Controller");




// Create a new shipping rate
router.post("/", createShippingRate);

// Get all shipping rates
router.get("/", getAllShippingRates);

// Get shipping rate by ID
router.get("/:id", getShippingRateById);

// Update shipping rate by ID
router.put("/:id", updateShippingRateById);

// Delete shipping rate by ID
router.delete("/:id", deleteShippingRateById);

module.exports = router;
