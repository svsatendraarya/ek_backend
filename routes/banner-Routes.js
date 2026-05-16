const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createBanner,
    getAllBanners,
    getBannerById,
    updateBannerById,
    deleteBannerById,
    addBannerImages,
    removeBannerImage,
} = require("../controllers/banner-Controller");

// Create Banner
router.post("/", upload, createBanner);

// Get All Banners
router.get("/", getAllBanners);

// Get Banner by ID
router.get("/:id", getBannerById);

// Update Banner By ID
router.put("/:id", upload, updateBannerById);

// Delete Banner By ID
router.delete("/:id", deleteBannerById);

// New Add-On Image API
router.put("/:id/add-image", upload, addBannerImages);

// New Remove Image API
router.put("/:id/remove-image", removeBannerImage);

module.exports = router;
