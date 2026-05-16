// routes/product-Routes.js
const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const multer = require("multer");
// const {
//     createProduct,
//     duplicateProduct,
//     getFilterProductsByCategories,
//     getAllProducts,
//     getProductById,
//     updateProductById,
//     deleteProductById,
//     addProductVariant,
//     removeProductVariant,
//     updateProductVariant,
// } = require("../controllers/product-Controller");

const {
    createProduct,
    duplicateProduct,
    updateProductById,
    deleteProductById,
    addProductVariant,
    removeProductVariant,
    updateProductVariant,
    uploadGalleryImage,
} = require("../controllers/product/productManage-Controller");


const {
    getAllProducts,
    getProductById,
    getFilterProductsByCategories,
    getTopSellingProducts,
    getProductsLite,
} = require("../controllers/product/productView-Controller");

const {
    softDeleteProduct,
    restoreProduct,
} = require("../controllers/product/productVisibility-Controller");



// Create Product (Handles both Simple & Variable Products)
router.post("/", upload, createProduct);

// Duplicate Product
router.post("/duplicate/:id", duplicateProduct);

// Fast, filtered, paginated list (Home/Carousels)
router.get("/list", getProductsLite);

// Filter Products by Categories (parent / sub category and Both)
router.get("/filter", getFilterProductsByCategories);

// Get all products
router.get("/", getAllProducts);

// Get Top Selling Products
router.get("/top-selling", getTopSellingProducts);

// Get a product by ID
router.get("/:id", getProductById);

// Update Product by ID (Only for Simple Product)
router.put("/:id", upload, updateProductById);

// Delete Product by ID
router.delete("/:id", deleteProductById);

// Add Product Variant (Handles Image Upload for Variants)
router.post("/add-variant", upload, addProductVariant);

// Remove Product Variant
router.delete("/remove-variant/:product_id", removeProductVariant);

// Update Product Variant (Includes Image Updates & AWS Cleanup)
router.put("/update-variant/:product_id/:variant_id", upload, updateProductVariant);

// Upload gallery image for a product (Simple or Variant)
router.post(
    "/upload-gallery-image/:productId",
    upload,
    uploadGalleryImage
);

// Soft Delete Product (mark as Archived)
router.put("/soft-delete/:id", softDeleteProduct);

// Restore Product (set back to Visible)
router.put("/restore/:id", restoreProduct);


module.exports = router;
