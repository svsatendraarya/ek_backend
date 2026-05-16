const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema({
    product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    review: {
        type: String,
        trim: true,
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
    },
    average_rating: {
        type: Number,
        default: 0,
    },
    total_reviews: {
        type: Number,
        default: 0,
    },
    review_image: {
        type: [String],
        default: null,
    },    
    is_approved: {
        type: Boolean,
        default: false,
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("Review", reviewSchema);
