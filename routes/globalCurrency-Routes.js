const express = require("express");
const router = express.Router();
const {
    createGlobalCurrency,
    getAllGlobalCurrencies,
    getGlobalCurrencyById,
    updateGlobalCurrencyById,
    deleteGlobalCurrencyById,
} = require("../controllers/globalCurrency-Controller");

// Create new currency
router.post("/", createGlobalCurrency);

// Get all currencies
router.get("/", getAllGlobalCurrencies);

// Get single currency
router.get("/:id", getGlobalCurrencyById);

// Update currency
router.put("/:id", updateGlobalCurrencyById);

// Delete currency
router.delete("/:id", deleteGlobalCurrencyById);

module.exports = router;
