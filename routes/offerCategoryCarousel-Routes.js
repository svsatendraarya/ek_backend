// routes/offerCategoryCarousel-Routes.js

const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");

const {
    createOfferCarousel,
    getAllOfferCarousels,
    getOfferCarouselById,
    updateOfferCarousel,
    deleteOfferCarousel
} = require("../controllers/offerCategoryCarousel-Controller");


// Create new carousel item
router.post("/", upload, createOfferCarousel);

// Get all carousel items
router.get("/", getAllOfferCarousels);

// Get single item by ID
router.get("/:id", getOfferCarouselById);

// Update carousel item by ID
router.put("/:id", upload, updateOfferCarousel);

// Delete carousel item by ID
router.delete("/:id", deleteOfferCarousel);

module.exports = router;
