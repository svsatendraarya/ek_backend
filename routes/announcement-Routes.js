// routes/announcement-Routes.js:-

const express = require("express");
const router = express.Router();

const {
    createAnnouncement,
    getAllAnnouncements,
    getAnnouncementById,
    updateAnnouncementById,
    deleteAnnouncementById,
} = require("../controllers/announcement-Controller");


// Create Announcement
router.post("/", createAnnouncement);

// Get All Announcements
router.get("/", getAllAnnouncements);

// Get Announcement by ID
router.get("/:id", getAnnouncementById);

// Update Announcement by ID
router.put("/:id", updateAnnouncementById);

// Delete Announcement by ID
router.delete("/:id", deleteAnnouncementById);


// Export router
module.exports = router;
