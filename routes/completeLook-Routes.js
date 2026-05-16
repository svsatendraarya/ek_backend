const express = require("express");
const router = express.Router();
const {
    createCompleteLook,
    getAllCompleteLooks,
    getCompleteLookById,
    getCompleteLookByProductId,
    updateCompleteLookById,
    deleteCompleteLookById
} = require("../controllers/completeLook-Controller");

// Create Complete Look
router.post("/", createCompleteLook);

// Get All Complete Looks
router.get("/", getAllCompleteLooks);

// Get Complete Look by Product ID
router.get("/by-product/:product_id", getCompleteLookByProductId);

// Get Complete Look by ID
router.get("/:id", getCompleteLookById);

// Update Complete Look by ID

router.put("/:id", updateCompleteLookById);

// Delete Complete Look by ID
router.delete("/:id", deleteCompleteLookById);

module.exports = router;
