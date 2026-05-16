// middlewares/auditLogger.js:-

const AuditLog = require("../models/AuditLog");

const logAction = async ({
    action_type,
    user_id = null,
    admin_id = null,
    status = "Success",
    metadata = {}
}) => {
    try {
        await AuditLog.create({
            action_type,
            user_id,
            admin_id,
            status,
            metadata,
        });
    } catch (error) {
        console.error("Audit Log Error:", error.message);
    }
};

module.exports = logAction;
