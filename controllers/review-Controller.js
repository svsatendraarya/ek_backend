const Review = require('../models/Review');
const Product = require('../models/Product');
const User = require('../models/User');
const { uploadFile, deleteFile } = require("../mediaHelper/upload");




// Update average rating and total reviews inside all Review docs of a product
const updateProductAverageRating = async (productId) => {
    const approvedReviews = await Review.find({ product_id: productId, is_approved: true });

    const totalReviews = approvedReviews.length;
    const averageRating = totalReviews === 0
        ? 0
        : approvedReviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews;

    // Update every review of this product with new average & count
    await Review.updateMany(
        { product_id: productId },
        {
            average_rating: averageRating.toFixed(1),
            total_reviews: totalReviews
        }
    );
};




// Create a new review 
const createReview = async (req, res) => {
    try {
        const {
            product_id,
            user_id,
            review,
            rating,
        } = req.body;

        // Validate required fields
        if (!product_id || !user_id || !rating) {
            return res.status(400).json({ message: "Required fields missing" });
        }

        // Check if the product exists
        const product = await Product.findById(product_id);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Check if the user exists
        const user = await User.findById(user_id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        // Upload review image(s) if provided
        const imageFiles = req.files?.filter(f => f.fieldname === "review_image") || [];
        const uploadedImages = [];

        for (let file of imageFiles) {
            const uploaded = await uploadFile(file, "reviews", true);
            if (!uploaded.error) uploadedImages.push(uploaded);
        }

        // Save the review
        const newReview = new Review({
            product_id,
            user_id,
            review,
            rating,
            review_image: uploadedImages.length > 0 ? uploadedImages : null,
            is_approved: false,
        });

        await newReview.save();

        res.status(201).json({
            message: "Review created successfully",
            review: newReview,
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get all reviews (admin use)
const getAllReviews = async (req, res) => {
    try {
        // Optional query filter: ?approved=true or ?approved=false
        const { approved } = req.query;
        const filter =
            approved === "true" ? { is_approved: true } :
            approved === "false" ? { is_approved: false } : {};

        const reviews = await Review.find(filter)
            .populate("product_id", "product_name")
            .populate("user_id", "name email");

        res.status(200).json({
            message: "Reviews fetched successfully!",
            data: reviews,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all approved reviews for a specific product
const getReviewsByProductId = async (req, res) => {
    try {
        const reviews = await Review.find({
            product_id: req.params.productId,
            is_approved: true,
        }).populate("user_id", "name");

        res.status(200).json({
            message: "Approved product reviews fetched successfully!",
            data: reviews,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get average rating and total reviews for a product
const getProductAverageRating = async (req, res) => {
    try {
        const productId = req.params.productId;

        const approvedReviews = await Review.find({ product_id: productId, is_approved: true });

        const totalReviews = approvedReviews.length;
        const averageRating = totalReviews === 0
            ? 0
            : approvedReviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews;

        res.status(200).json({
            product_id: productId,
            average_rating: Number(averageRating.toFixed(1)),
            total_reviews: totalReviews,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};





// Approve a review by ID (admin only)
const approveReview = async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) {
            return res.status(404).json({ message: "Review not found" });
        }

        review.is_approved = true;
        await review.save();

        // Update average rating after approval
        await updateProductAverageRating(review.product_id);

        res.status(200).json({
            message: "Review approved successfully!",
            data: review,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get a specific review by ID
const getReviewById = async (req, res) => {
    try {
        const review = await Review.findById(req.params.id)
            .populate("product_id", "name")
            .populate("user_id", "name email");

        if (!review) {
            return res.status(404).json({ message: "Review not found" });
        }

        res.status(200).json({
            message: "Review fetched successfully!",
            data: review,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Update a review by ID (only rating and review_image)
const updateReviewById = async (req, res) => {
    try {
        const { id } = req.params;
        const { rating } = req.body;

        const existingReview = await Review.findById(id);
        if (!existingReview) {
            return res.status(404).json({ message: "Review not found" });
        }

        // --- Update 'rating' only if provided (and valid) ---
        if (typeof rating !== "undefined") {
            const ratingValue = Number(rating);
            if (Number.isNaN(ratingValue) || ratingValue < 1 || ratingValue > 5) {
                return res.status(400).json({ message: "Invalid rating. Must be a number between 1 and 5." });
            }
            existingReview.rating = ratingValue;
        }

        // --- Update 'review_image' only if new files are provided ---
        const incomingImageFiles = req.files?.filter((file) => file.fieldname === "review_image") || [];
        if (incomingImageFiles.length > 0) {
            // Delete old images from S3 if any
            if (Array.isArray(existingReview.review_image) && existingReview.review_image.length > 0) {
                for (const imageUrl of existingReview.review_image) {
                    await deleteFile(imageUrl);
                }
            }

            // Upload new images
            const uploadedImageUrls = [];
            for (const imageFile of incomingImageFiles) {
                const uploadedResult = await uploadFile(imageFile, "reviews", true);
                if (!uploadedResult.error) {
                    uploadedImageUrls.push(uploadedResult);
                }
            }
            existingReview.review_image = uploadedImageUrls.length > 0 ? uploadedImageUrls : null;
        }

        await existingReview.save();

        // If this review is approved, refresh product averages
        if (existingReview.is_approved) {
            await updateProductAverageRating(existingReview.product_id);
        }

        res.status(200).json({
            message: "Review updated successfully!",
            data: existingReview,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Delete a review by ID (and its image(s) from S3)
const deleteReviewById = async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) {
            return res.status(404).json({ message: "Review not found" });
        }

        // Delete all associated images from S3 if present
        if (Array.isArray(review.review_image)) {
            for (let imageUrl of review.review_image) {
                await deleteFile(imageUrl);
            }
        }

        await Review.findByIdAndDelete(req.params.id);

        // Update average rating if approved review was deleted
        if (review.is_approved) {
            await updateProductAverageRating(review.product_id);
        }

        res.status(200).json({
            message: "Review deleted",
            data: review,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Export all functions
module.exports = {
    createReview,
    getAllReviews,
    getReviewsByProductId,
    approveReview,
    getReviewById,
    getProductAverageRating,
    updateReviewById,
    deleteReviewById,
};
