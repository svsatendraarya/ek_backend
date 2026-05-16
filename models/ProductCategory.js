const mongoose = require("mongoose");


const subCategorySchema = new mongoose.Schema({
    sub_category_name: {
        type: String,
        required: [true, "Sub-category name is required"],
        trim: true,
    },
    sub_category_image: {
        type: String, // AWS S3 URL
        default: null,
    }
});



const productCategorySchema = new mongoose.Schema({
    category_name: {
        type: String,
        required: [true, "Category name is required"],
        unique: true,
        trim: true, // Remove white spaces from the beginning and end of the string
    },
    category_image: {
        type: String, // AWS S3 URL
        default: null,
    },
    sub_categories: [subCategorySchema] // Array of sub-categories
}, {
    timestamps: true, // Add timestamps to the schema
    versionKey: false, // Remove the version key from the schema
});

module.exports = mongoose.model("ProductCategory", productCategorySchema);