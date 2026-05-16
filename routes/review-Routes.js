// routes/review-Routes.js (fixed order)

const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createReview,
    getAllReviews,
    getReviewsByProductId,
    approveReview,
    getReviewById,
    getProductAverageRating,
    updateReviewById,
    deleteReviewById
} = require("../controllers/review-Controller");

// Create a new review
router.post("/", upload, createReview);

// Get all reviews (optional ?approved=true/false)
router.get("/", getAllReviews);

// Get average rating and total reviews for a product
router.get("/product/:productId/average", getProductAverageRating);

// Get reviews for specific product (approved only)
router.get("/product/:productId", getReviewsByProductId);

// Get specific review by ID (keep this AFTER the product routes)
router.get("/:id", getReviewById);

// Approve review By ID (admin only)
router.put("/:id/approve", approveReview);

// Update review by ID (only rating and review_image)
router.put("/:id", upload, updateReviewById);

// Delete review by ID
router.delete("/:id", deleteReviewById);

module.exports = router;
