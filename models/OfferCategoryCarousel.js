// models/OfferCategoryCarousel.js

const mongoose = require("mongoose");

const offerCategoryCarouselSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    image: {
        type: String,
        required: true,
    },
    select_category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
        default: null,
    },
    page_link: {
        type: String,
        default: null,
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("OfferCategoryCarousel", offerCategoryCarouselSchema);
