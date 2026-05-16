const mongoose = require("mongoose");

// Schema for Recent Collection
const recentCollectionSchema = new mongoose.Schema({
    recent_collection_name: {
        type: String,
        required: true,
        trim: true,
    },
    recent_collection_image: {
        type: String,
        default: null, // S3 image URL
    },
    recent_collection_link: {
        type: String,
        required: true,
        trim: true,
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("RecentCollection", recentCollectionSchema);
