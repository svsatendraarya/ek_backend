const mongoose = require("mongoose");

const collectionSchema = new mongoose.Schema({
    collection_name: {
        type: String,
        required: true,
        trim: true
    },
    collection_image: {
        type: String,
        default: null,
    },
    page_link: {
        type: String,
        required: true,
        trim: true
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Collection", collectionSchema);
