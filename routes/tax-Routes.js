const express = require("express");
const router = express.Router();
const {
    createTax,
    getAllTaxes,
    getTaxById,
    updateTaxById,
    deleteTaxById
} = require("../controllers/tax-Controller");



// Create Tax
router.post("/", createTax);

// Get all Taxes
router.get("/", getAllTaxes);

// Get Tax by ID
router.get("/:id", getTaxById);

// Update Tax by ID
router.put("/:id", updateTaxById);

// Delete Tax by ID
router.delete("/:id", deleteTaxById);

module.exports = router;
