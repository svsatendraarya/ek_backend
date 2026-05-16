const SizeChart = require("../models/SizeChart");
const Product = require("../models/Product");
const ProductCategory = require("../models/ProductCategory");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");



// Create a new Size Chart with Image Upload
const createSizeChart = async (req, res) => {
    try {
        const { product_id, category_id } = req.body;

        // Ensure product_id is provided
        if (!product_id) {
            return res.status(400).json({ message: "Product ID is required" });
        }

        // Validate product exists
        const product = await Product.findById(product_id);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Validate category exists if provided
        if (category_id) {
            const category = await ProductCategory.findById(category_id);
            if (!category) {
                return res.status(404).json({ message: "Category not found" });
            }
        }

        // Prevent duplicate size chart for same product
        const existing = await SizeChart.findOne({ product_id });
        if (existing) {
            return res.status(400).json({ message: "A size chart for this product already exists" });
        }

        // Ensure image file is uploaded
        const imageFile = req.files?.find(f => f.fieldname === "chart_image");
        if (!imageFile) {
            return res.status(400).json({ message: "Chart image is required" });
        }

        // Upload image
        const uploadedImage = await uploadFile(imageFile, "size-charts", true);
        if (uploadedImage.error) {
            return res.status(400).json({ message: uploadedImage.error });
        }

        // Save document
        const sizeChart = new SizeChart({
            chart_image: uploadedImage,
            product_id,
            category_id: category_id || null
        });

        await sizeChart.save();

        // Populate product and category
        const populated = await sizeChart.populate("product_id", "product_name").populate("category_id", "category_name");

        res.status(201).json({
            message: "Size chart created",
            data: {
                ...populated.toObject(),
                product: populated.product_id,
                category: populated.category_id,
            }
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all Size Charts with product & category info (and renamed fields)
const getAllSizeCharts = async (req, res) => {
    try {
        const charts = await SizeChart.find()
            .populate("product_id", "product_name")
            .populate("category_id", "category_name");

        const formatted = charts.map(chart => ({
            _id: chart._id,
            chart_image: chart.chart_image,
            product: chart.product_id,
            category: chart.category_id || null,
            createdAt: chart.createdAt,
            updatedAt: chart.updatedAt
        }));

        res.status(200).json({
            message: "Size charts fetched",
            data: formatted
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Size Chart by ID
const getSizeChartById = async (req, res) => {
    try {
        const chart = await SizeChart.findById(req.params.id)
            .populate("product_id", "product_name")
            .populate("category_id", "category_name");

        if (!chart) {
            return res.status(404).json({ message: "Size chart not found" });
        }

        res.status(200).json({
            message: "Size chart fetched",
            data: {
                _id: chart._id,
                chart_image: chart.chart_image,
                product: chart.product_id,
                category: chart.category_id || null,
                createdAt: chart.createdAt,
                updatedAt: chart.updatedAt
            }
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Size Chart by ID
const updateSizeChartById = async (req, res) => {
    try {
        const { product_id, category_id } = req.body;

        const chart = await SizeChart.findById(req.params.id);
        if (!chart) {
            return res.status(404).json({ message: "Size chart not found" });
        }

        let updatedData = {};

        // Validate and update product_id
        if (product_id) {
            const product = await Product.findById(product_id);
            if (!product) {
                return res.status(404).json({ message: "Product not found" });
            }

            const duplicate = await SizeChart.findOne({ product_id });
            if (duplicate && duplicate._id.toString() !== req.params.id) {
                return res.status(400).json({ message: "Another size chart already exists for this product" });
            }

            updatedData.product_id = product_id;
        }

        // Validate and update category_id
        if (category_id !== undefined) {
            if (category_id) {
                const category = await ProductCategory.findById(category_id);
                if (!category) {
                    return res.status(404).json({ message: "Category not found" });
                }
                updatedData.category_id = category_id;
            }

            if (!category_id) {
                updatedData.category_id = null;
            }
        }

        // Handle optional image update
        const imageFile = req.files?.find(f => f.fieldname === "chart_image");
        if (imageFile) {
            const uploadedImage = await uploadFile(imageFile, "size-charts", true);
            if (chart.chart_image) {
                await deleteFile(chart.chart_image);
            }
            updatedData.chart_image = uploadedImage;
        }

        const updatedChart = await SizeChart.findByIdAndUpdate(
            req.params.id,
            updatedData,
            { new: true }
        ).populate("product_id", "product_name").populate("category_id", "category_name");

        res.status(200).json({
            message: "Size chart updated",
            data: {
                _id: updatedChart._id,
                chart_image: updatedChart.chart_image,
                product: updatedChart.product_id,
                category: updatedChart.category_id || null,
                createdAt: updatedChart.createdAt,
                updatedAt: updatedChart.updatedAt
            }
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Size Chart by ID (and image)
const deleteSizeChartById = async (req, res) => {
    try {
        const chart = await SizeChart.findById(req.params.id);
        if (!chart) {
            return res.status(404).json({ message: "Size chart not found" });
        }

        if (chart.chart_image) {
            await deleteFile(chart.chart_image);
        }

        await SizeChart.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Size chart deleted",
            data: chart
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export all functions
module.exports = {
    createSizeChart,
    getAllSizeCharts,
    getSizeChartById,
    updateSizeChartById,
    deleteSizeChartById,
};
