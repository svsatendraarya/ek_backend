const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createProductAttribute,
    getAllProductAttributes,
    getProductAttributeById,
    updateProductAttributeById,
    deleteProductAttributeById,
} = require("../controllers/productAttribute-Controller");



// Create a new Product Attribute
router.post("/", upload, createProductAttribute);

// Get all Product Attributes
router.get("/", getAllProductAttributes);

// Get a Product Attribute by ID
router.get("/:id", getProductAttributeById);

// Update a Product Attribute by ID
router.put("/:id", upload, updateProductAttributeById);

// Delete a Product Attribute by ID
router.delete("/:id", deleteProductAttributeById);



// Export the module
module.exports = router;
