// controllers/product/productVisibility-Controller.js

const Product = require("../../models/Product");
const logAction = require("../../middlewares/auditLogger");


// Soft Delete Product (mark as Archived)
const softDeleteProduct = async (req, res) => {
    try {
        const productId = req.params.id;

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        const updatedProduct = await Product.findByIdAndUpdate(
            productId,
            { product_visibility: "Archived" },
            { new: true }
        );

        await logAction({
            action_type: "SOFT_DELETE_PRODUCT",
            metadata: {
                product_id: updatedProduct._id,
                product_name: updatedProduct.product_name
            }
        });

        res.status(200).json({
            message: "Product marked as Archived.",
            data: updatedProduct
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Restore Product (set back to Visible)
const restoreProduct = async (req, res) => {
    try {
        const productId = req.params.id;

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        if (product.product_visibility !== "Archived") {
            return res.status(400).json({ message: "Only Archived products can be restored." });
        }

        const restoredProduct = await Product.findByIdAndUpdate(
            productId,
            { product_visibility: "Visible" },
            { new: true }
        );

        await logAction({
            action_type: "RESTORE_PRODUCT",
            metadata: {
                product_id: restoredProduct._id,
                product_name: restoredProduct.product_name
            }
        });

        res.status(200).json({
            message: "Product restored to Visible.",
            data: restoredProduct
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


// Export the functions for use in routes
module.exports = {
    softDeleteProduct,
    restoreProduct
};
