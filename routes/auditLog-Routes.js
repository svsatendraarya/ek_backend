const express = require("express");
const router = express.Router();
const { 
    getAuditLogs,
    getAuditLogById,
    deleteAuditLogById
} = require("../controllers/auditLog-Controller");

// GET latest 100 audit logs
router.get("/", getAuditLogs);

// GET specific audit log by ID
router.get("/:id", getAuditLogById);

// DELETE specific audit log by ID
router.delete("/:id", deleteAuditLogById);

module.exports = router;
