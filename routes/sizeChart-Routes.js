const express = require("express");
const router = express.Router();
const {
    createSizeChart,
    getAllSizeCharts,
    getSizeChartById,
    updateSizeChartById,
    deleteSizeChartById
} = require("../controllers/sizeChart-Controller");
const { upload } = require("../mediaHelper/upload");

// Create Size Chart
router.post("/", upload, createSizeChart);

// Get All Size Charts
router.get("/", getAllSizeCharts);

// Get Size Chart by ID
router.get("/:id", getSizeChartById);

// Update Size Chart by ID
router.put("/:id", upload, updateSizeChartById);

// Delete Size Chart by ID
router.delete("/:id", deleteSizeChartById);

module.exports = router;
