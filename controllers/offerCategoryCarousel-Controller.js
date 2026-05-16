// controllers/offerCategoryCarousel-Controller.js

const OfferCategoryCarousel = require("../models/OfferCategoryCarousel");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");



// Create new carousel item
const createOfferCarousel = async (req, res) => {
    try {
        const { name, select_category, page_link } = req.body;

        const imageFile = req.files?.find(f => f.fieldname === "image");
        if (!imageFile) return res.status(400).json({ message: "Image is required" });

        const imageUrl = await uploadFile(imageFile, "offerCarousel", true);

        const newItem = await OfferCategoryCarousel.create({
            name,
            image: imageUrl,
            select_category,
            page_link
        });

        res.status(201).json({
            message: "Carousel item created successfully",
            data: newItem,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all carousel items
const getAllOfferCarousels = async (req, res) => {
    try {
        const items = await OfferCategoryCarousel.find().populate("select_category");

        res.status(200).json({
            message: "Carousel items fetched successfully!",
            data: items,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get single item by ID
const getOfferCarouselById = async (req, res) => {
    try {
        const item = await OfferCategoryCarousel.findById(req.params.id).populate("select_category");

        if (!item) {
            return res.status(404).json({ message: "Item not found" });
        }

        res.status(200).json({
            message: "Carousel item fetched successfully!",
            data: item,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update carousel item by ID
const updateOfferCarousel = async (req, res) => {
    try {
        const { name, select_category, page_link } = req.body;
        const item = await OfferCategoryCarousel.findById(req.params.id);

        if (!item) return res.status(404).json({ message: "Item not found" });

        // Update image if a new one is provided
        const imageFile = req.files?.find(f => f.fieldname === "image");
        if (imageFile) {
            const newImageUrl = await uploadFile(imageFile, "offerCarousel", true);

            if (item.image) await deleteFile(item.image);

            item.image = newImageUrl;
        }

        item.name = name || item.name;
        item.select_category = select_category || item.select_category;
        item.page_link = page_link || item.page_link;

        await item.save();

        res.status(200).json({
            message: "Carousel item updated successfully!",
            data: item,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete carousel item by ID
const deleteOfferCarousel = async (req, res) => {
    try {
        const item = await OfferCategoryCarousel.findById(req.params.id);

        if (!item) {
            return res.status(404).json({ message: "Item not found" });
        }

        if (item.image) {
            await deleteFile(item.image);
        }

        await OfferCategoryCarousel.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Carousel item deleted successfully!",
            data: item
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Exports Module
module.exports = {
    createOfferCarousel,
    getAllOfferCarousels,
    getOfferCarouselById,
    updateOfferCarousel,
    deleteOfferCarousel
};
