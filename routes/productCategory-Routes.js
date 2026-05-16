const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createProductCategory,
    getAllProductCategories,
    getProductCategoryById,
    updateProductCategoryById,
    deleteProductCategoryById,
    addSubCategory,
    updateSubCategory,
    removeSubCategory
} = require("../controllers/productCategory-Controller");

// Create a new Product Category
router.post("/", upload, createProductCategory);

// Get all Product Categories
router.get("/", getAllProductCategories);

// Get a Product Category by ID
router.get("/:id", getProductCategoryById);

// Update a Product Category by ID
router.put("/:id", upload, updateProductCategoryById);

// Delete a Product Category by ID
router.delete("/:id", deleteProductCategoryById);


// Sub-Category Routes

// Add a new sub-category to a category
router.post(
    "/add-sub-category/:category_id",
    upload,
    addSubCategory
);

// Update a sub-category of a category
router.put(
    "/update-sub-category/:category_id/:sub_category_id",
    upload,
    updateSubCategory
);

// Remove a sub-category from a category
router.delete(
    "/remove-sub-category/:category_id/:sub_category_id",
    removeSubCategory
);


module.exports = router;
