const CompleteLook = require("../models/CompleteLook");
const Product = require("../models/Product");



// Create Complete Look
const createCompleteLook = async (req, res) => {
    try {
        const { product_id, complete_look_products_id } = req.body;

        if (!product_id || !Array.isArray(complete_look_products_id)) {
            return res.status(400).json({
                message: "product_id and complete_look_products_id array are required"
            });
        }

        // Validate main product
        const mainProduct = await Product.findById(product_id);
        if (!mainProduct) {
            return res.status(404).json({
                message: "Main product not found"
            });
        }

        // Validate each product in complete_look_products_id
        if (complete_look_products_id.length < 2 || complete_look_products_id.length > 4) {
            return res.status(400).json({
                message: "complete_look_products_id must contain between 2 to 4 product IDs"
            });
        }

        for (const id of complete_look_products_id) {
            const exists = await Product.findById(id);
            if (!exists) {
                return res.status(404).json({ message: `Product with ID ${id} not found` });
            }
        }

        // Create new CompleteLook
        const look = await CompleteLook.create({ product_id, complete_look_products_id });

        res.status(201).json({
            message: "Complete look created successfully",
            data: look
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all Complete Looks
const getAllCompleteLooks = async (req, res) => {
    try {
        const looks = await CompleteLook.find()
            .populate(
                "product_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .populate(
                "complete_look_products_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .lean();

        const transformVariants = (variants) => {
            return (variants || []).map(variant => {
                const transformed = {};

                if (variant.price != null) transformed.price = variant.price;
                if (variant.compare_price != null) transformed.compare_price = variant.compare_price;
                if (variant.image) transformed.image = variant.image;
                if (variant.gallery_image && variant.gallery_image.length > 0) {
                    transformed.gallery_image = variant.gallery_image;
                }
                if (variant.variant_status) transformed.variant_status = variant.variant_status;

                return transformed;
            });
        };

        const transformProduct = (product) => {
            if (!product) return null;

            const transformed = {
                _id: product._id,
                product_name: product.product_name,
            };

            if (product.price != null) transformed.price = product.price;
            if (product.compare_price != null) transformed.compare_price = product.compare_price;
            if (product.image) transformed.image = product.image;
            if (product.gallery_image && product.gallery_image.length > 0) {
                transformed.gallery_image = product.gallery_image;
            }

            const variants = transformVariants(product.product_variants);
            if (variants.length > 0) transformed.product_variants = variants;

            return transformed;
        };

        const transformed = looks.map(look => ({
            _id: look._id,
            product: transformProduct(look.product_id),
            complete_look_products: (look.complete_look_products_id || []).map(transformProduct),
            createdAt: look.createdAt,
            updatedAt: look.updatedAt
        }));

        res.status(200).json({
            message: "All complete looks fetched successfully",
            data: transformed
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Complete Look by ID
const getCompleteLookById = async (req, res) => {
    try {
        const { id } = req.params;

        const look = await CompleteLook.findById(id)
            .populate(
                "product_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .populate(
                "complete_look_products_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .lean();

        if (!look) {
            return res.status(404).json({ message: "Complete look not found" });
        }

        // Helper to transform product_variants
        const transformVariants = (variants) => {
            return (variants || []).map(variant => {
                const transformed = {};

                if (variant.price != null) transformed.price = variant.price;
                if (variant.compare_price != null) transformed.compare_price = variant.compare_price;
                if (variant.image) transformed.image = variant.image;
                if (Array.isArray(variant.gallery_image) && variant.gallery_image.length > 0) {
                    transformed.gallery_image = variant.gallery_image;
                }
                if (variant.variant_status) transformed.variant_status = variant.variant_status;

                return transformed;
            });
        };

        // Helper to transform product or variant data
        const transformProduct = (product) => {
            if (!product) return null;

            const transformed = {
                _id: product._id,
                product_name: product.product_name,
            };

            if (product.price != null) transformed.price = product.price;
            if (product.compare_price != null) transformed.compare_price = product.compare_price;
            if (product.image) transformed.image = product.image;
            if (Array.isArray(product.gallery_image) && product.gallery_image.length > 0) {
                transformed.gallery_image = product.gallery_image;
            }

            const variants = transformVariants(product.product_variants);
            if (variants.length > 0) transformed.product_variants = variants;

            return transformed;
        };

        const transformed = {
            _id: look._id,
            product: transformProduct(look.product_id),
            complete_look_products: (look.complete_look_products_id || []).map(transformProduct),
            createdAt: look.createdAt,
            updatedAt: look.updatedAt
        };

        res.status(200).json({
            message: "Complete look fetched successfully",
            data: transformed
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Complete Look by Product ID
const getCompleteLookByProductId = async (req, res) => {
    try {
        const { product_id } = req.params;

        const look = await CompleteLook.findOne({ product_id })
            .populate(
                "product_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .populate(
                "complete_look_products_id",
                "product_name price compare_price image gallery_image product_variants"
            )
            .lean();

        if (!look) {
            return res.status(404).json({ message: "No complete look found for this product" });
        }

        const transformVariants = (variants) => {
            return (variants || []).map(variant => {
                const transformed = {};
                if (variant.price != null) transformed.price = variant.price;
                if (variant.compare_price != null) transformed.compare_price = variant.compare_price;
                if (variant.image) transformed.image = variant.image;
                if (Array.isArray(variant.gallery_image) && variant.gallery_image.length > 0) {
                    transformed.gallery_image = variant.gallery_image;
                }
                if (variant.variant_status) transformed.variant_status = variant.variant_status;
                return transformed;
            });
        };

        const transformProduct = (product) => {
            if (!product) return null;
            const transformed = {
                _id: product._id,
                product_name: product.product_name,
            };
            if (product.price != null) transformed.price = product.price;
            if (product.compare_price != null) transformed.compare_price = product.compare_price;
            if (product.image) transformed.image = product.image;
            if (Array.isArray(product.gallery_image) && product.gallery_image.length > 0) {
                transformed.gallery_image = product.gallery_image;
            }
            const variants = transformVariants(product.product_variants);
            if (variants.length > 0) transformed.product_variants = variants;
            return transformed;
        };

        const transformed = {
            _id: look._id,
            product: transformProduct(look.product_id),
            complete_look_products: (look.complete_look_products_id || []).map(transformProduct),
            createdAt: look.createdAt,
            updatedAt: look.updatedAt
        };

        res.status(200).json({
            message: "Complete look fetched successfully",
            data: transformed
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Complete Look by ID
const updateCompleteLookById = async (req, res) => {
    try {
        const { id } = req.params;
        const { product_id, complete_look_products_id } = req.body;

        if (!product_id || !Array.isArray(complete_look_products_id)) {
            return res.status(400).json({
                message: "product_id and complete_look_products_id array are required"
            });
        }

        // Check if the new product_id exists
        const mainProduct = await Product.findById(product_id);
        if (!mainProduct) {
            return res.status(404).json({
                message: "Main product not found"
            });
        }

        // Validate each product in complete_look_products_id
        if (complete_look_products_id.length < 2 || complete_look_products_id.length > 4) {
            return res.status(400).json({
                message: "complete_look_products_id must contain between 2 to 4 product IDs"
            });
        }

        for (const id of complete_look_products_id) {
            const exists = await Product.findById(id);
            if (!exists) {
                return res.status(404).json({ message: `Product with ID ${id} not found` });
            }
        }

        // Update CompleteLook
        const look = await CompleteLook.findByIdAndUpdate(
            id,
            { product_id, complete_look_products_id },
            { new: true }
        );

        if (!look) {
            return res.status(404).json({ message: "Complete look not found" });
        }

        res.status(200).json({
            message: "Complete look updated successfully",
            data: look
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Complete Look by ID
const deleteCompleteLookById = async (req, res) => {
    try {
        const { id } = req.params;

        const deleted = await CompleteLook.findByIdAndDelete(id);

        if (!deleted) {
            return res.status(404).json({ message: "Complete look not found" });
        }

        res.status(200).json({
            message: "Complete look deleted successfully",
            data: deleted
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Exporting the functions
module.exports = {
    createCompleteLook,
    getAllCompleteLooks,
    getCompleteLookById,
    getCompleteLookByProductId,
    updateCompleteLookById,
    deleteCompleteLookById
};
