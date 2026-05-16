// routes/invoice-Routes.js

const express = require("express");
const router = express.Router();
const {
    createOrUpdateInvoice,
    getAllInvoices,
    getInvoiceById,
    getInvoiceByOrderId,
    deleteInvoiceById
} = require("../controllers/invoice-Controller");

const { upload } = require("../mediaHelper/upload");

// Create or Update Invoice (POST) — upload PDF
router.post("/", upload, createOrUpdateInvoice);

// Get All Invoices
router.get("/", getAllInvoices);

// Get Invoice by ID
router.get("/:id", getInvoiceById);

// Get Invoice by Order ID
router.get("/order/:order_id", getInvoiceByOrderId);

// Delete Invoice by ID
router.delete("/:id", deleteInvoiceById);

module.exports = router;
