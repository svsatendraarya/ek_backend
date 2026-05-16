const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");

const {
    createCollection,
    getAllCollections,
    getCollectionById,
    updateCollectionById,
    deleteCollectionById
} = require("../controllers/collection-Controller");

// Create a new Collection
router.post("/", upload, createCollection);

// Get all Collections
router.get("/", getAllCollections);

// Get a Collection by ID
router.get("/:id", getCollectionById);

// Update a Collection by ID (including Image)
router.put("/:id", upload, updateCollectionById);

// Delete a Collection by ID
router.delete("/:id", deleteCollectionById);

module.exports = router;
