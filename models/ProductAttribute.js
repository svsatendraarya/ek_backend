const mongoose = require("mongoose");

const productAttributeSchema = new mongoose.Schema({
    attribute_name: {
        type: String,
        required: true,
        trim: true
    },
    attribute_value: {
        type: String,
        required: true,
        trim: true
    },
    attribute_image: {
        type: String,
        default: null, // Make it optional
    }
}, {
    timestamps: true,
    versionKey: false
});

// // Ensure `variant_name` and `variant_value` combination is unique
// productAttributeSchema.index({ variant_name: 1, variant_value: 1 }, { unique: true });

module.exports = mongoose.model("ProductAttribute", productAttributeSchema);
