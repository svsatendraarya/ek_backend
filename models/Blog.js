const mongoose = require("mongoose");

const blogSchema = new mongoose.Schema({
    blog_title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
    },
    tags: {
        type: [String],
        default: [],
    },
    image: {
        type: String,
        default: null,
    },
    meta_title: {
        type: String,
    },
    meta_description: {
        type: String,
    },
    meta_keywords: {
        type: [String],
        default: [],
    },
    slug: {
        type: String,
        unique: true,
    },
    related_products: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
    }],
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("Blog", blogSchema);
