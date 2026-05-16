// controllers/auditLog-Controller.js

const AuditLog = require("../models/AuditLog");


// Get latest 100 audit logs with optional filters
const getAuditLogs = async (req, res) => {
    try {
        const { userType, actionType, status } = req.query;

        const filter = {};

        // Filter by userType (admin or user)
        if (userType === "admin") {
            filter.admin_id = { $ne: null };
        }

        if (userType === "user") {
            filter.user_id = { $ne: null };
        }

        // Filter by specific action type
        if (actionType) {
            filter.action_type = actionType;
        }

        // Filter by status (Success, Failed, etc.)
        if (status) {
            filter.status = status;
        }

        const logs = await AuditLog.find(filter)
            .sort({ createdAt: -1 })
            .limit(5000);

        res.status(200).json({
            message: "Audit logs fetched successfully!",
            data: logs,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get audit log by ID
const getAuditLogById = async (req, res) => {
    try {
        const { id } = req.params;
        const log = await AuditLog.findById(id);
        if (!log) {
            return res.status(404).json({ message: "Audit log not found!" });
        }
        res.status(200).json({
            message: "Audit log fetched successfully!",
            data: log,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Delete audit log by ID
const deleteAuditLogById = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedLog = await AuditLog.findByIdAndDelete(id);
        if (!deletedLog) {
            return res.status(404).json({ message: "Audit log not found!" });
        }
        res.status(200).json({
            message: "Audit log deleted successfully!",
            data: deletedLog,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


module.exports = {
    getAuditLogs,
    getAuditLogById,
    deleteAuditLogById,
};
