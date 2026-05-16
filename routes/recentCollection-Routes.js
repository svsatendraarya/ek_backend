const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");

const {
    createRecentCollection,
    getAllRecentCollections,
    getRecentCollectionById,
    updateRecentCollectionById,
    deleteRecentCollectionById
} = require("../controllers/recentCollection-Controller");

// Create recent collection
router.post("/", upload, createRecentCollection);

// Get all recent collections
router.get("/", getAllRecentCollections);

// Get Recent Collection By ID
router.get("/:id", getRecentCollectionById);

// Update Recent Collection By ID (image replace supported)
router.put("/:id", upload, updateRecentCollectionById);

// Delete Recent Collection By ID
router.delete("/:id", deleteRecentCollectionById);

module.exports = router;
