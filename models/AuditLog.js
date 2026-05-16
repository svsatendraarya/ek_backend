// models/AuditLog.js:-

const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({
    action_type: {
        type: String,
        required: true,
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    admin_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    status: {
        type: String,
        default: "Success",
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
    },  
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("AuditLog", auditLogSchema);