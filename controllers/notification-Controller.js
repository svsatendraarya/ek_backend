const Notification = require("../models/Notification");


// Send Notification
const sendNotification = async (req, res) => {
    try {
        const { userId, type, message, targetUrl, priority } = req.body;

        if (!userId || !type || !message) {
            return res.status(400).json({ message: "userId, type, and message are required." });
        }

        const newNotification = new Notification({
            userId,
            type,
            message,
            targetUrl,
            priority,
        });

        await newNotification.save();

        // Emit real-time notification via Socket.IO
        if (req.io) {
            req.io.to(userId.toString()).emit("notification", newNotification);
        }

        res.status(201).json({
            message: "Notification sent successfully.",
            data: newNotification
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Notifications (with filters and pagination)
const getNotifications = async (req, res) => {
    try {
        const { userId } = req.params;
        const { type, status, page = 1, limit = 10 } = req.query;

        const query = { userId };

        if (type) query.type = type;
        if (status === "unread") query.isRead = false;
        if (status === "read") query.isRead = true;

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(parseInt(limit));

        const total = await Notification.countDocuments(query);

        res.status(200).json({
            message: "Notifications fetched successfully.",
            data: notifications,
            pagination: {
                total,
                page: parseInt(page),
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Mark Notification as Read
const markAsRead = async (req, res) => {
    try {
        const { id } = req.params;

        const notification = await Notification.findByIdAndUpdate(id, { isRead: true }, { new: true });

        if (!notification) {
            return res.status(404).json({ message: "Notification not found." });
        }

        res.status(200).json({
            message: "Notification marked as read.",
            data: notification
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Mark All Notifications as Read
const markAllAsRead = async (req, res) => {
    try {
        const { userId } = req.params;

        await Notification.updateMany({ userId, isRead: false }, { isRead: true });

        res.status(200).json({
            message: "All notifications marked as read."
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Notification
const deleteNotification = async (req, res) => {
    try {
        const { id } = req.params;

        const deleted = await Notification.findByIdAndDelete(id);

        if (!deleted) {
            return res.status(404).json({ message: "Notification not found." });
        }

        res.status(200).json({
            message: "Notification deleted successfully.",
            data: deleted
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


// Update Notification Preferences (optional extension)
const updatePreferences = async (req, res) => {
    // You can save preferences in a separate UserProfile or Settings model
    res.status(501).json({ message: "Preference handling not implemented yet." });
};



module.exports = {
    sendNotification,
    getNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    updatePreferences
};
