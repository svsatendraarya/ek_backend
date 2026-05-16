const express = require("express");
const router = express.Router();
const {
    sendNotification,
    getNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    updatePreferences,
} = require("../controllers/notification-Controller");

// Send Notification
router.post("/send", sendNotification);

// Get Notifications (with filters and pagination)
router.get("/:userId", getNotifications);

// Mark Notification as Read
router.put("/mark-read/:id", markAsRead);

// Mark All Notifications as Read
router.put("/mark-all-read/:userId", markAllAsRead);

// Delete Notification
router.delete("/:id", deleteNotification);

// Update Notification Preferences (optional extension)
router.put("/preferences/:userId", updatePreferences);

module.exports = router;
