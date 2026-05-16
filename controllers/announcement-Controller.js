// controllers/announcement-Controller.js:-

const Announcement = require("../models/Announcement");


// Create a new Announcement
const createAnnouncement = async (req, res) => {
    try {
        const { sales_name, start, end } = req.body;

        // Validate required fields
        if (!sales_name || !start || !end) {
            return res.status(400).json({ message: "sales_name, start, and end are required" });
        }

        // Save document
        const announcement = new Announcement({ sales_name, start, end });
        await announcement.save();

        res.status(201).json({
            message: "Announcement created",
            data: announcement,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get all Announcements (sorted by creation time)
const getAllAnnouncements = async (req, res) => {
    try {
        const announcements = await Announcement.find().sort({ createdAt: -1 });

        res.status(200).json({
            message: "Announcements fetched",
            data: announcements,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get Announcement by ID
const getAnnouncementById = async (req, res) => {
    try {
        const announcement = await Announcement.findById(req.params.id);

        if (!announcement) {
            return res.status(404).json({ message: "Announcement not found" });
        }

        res.status(200).json({
            message: "Announcement fetched",
            data: announcement,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Update Announcement by ID
const updateAnnouncementById = async (req, res) => {
    try {
        const { sales_name, start, end } = req.body;

        const updated = await Announcement.findByIdAndUpdate(
            req.params.id,
            { sales_name, start, end },
            { new: true }
        );

        if (!updated) {
            return res.status(404).json({ message: "Announcement not found" });
        }

        res.status(200).json({
            message: "Announcement updated",
            data: updated,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Delete Announcement by ID
const deleteAnnouncementById = async (req, res) => {
    try {
        const deleted = await Announcement.findByIdAndDelete(req.params.id);

        if (!deleted) {
            return res.status(404).json({ message: "Announcement not found" });
        }

        res.status(200).json({
            message: "Announcement deleted",
            data: deleted,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export all functions
module.exports = {
    createAnnouncement,
    getAllAnnouncements,
    getAnnouncementById,
    updateAnnouncementById,
    deleteAnnouncementById,
};
