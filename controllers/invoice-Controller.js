// controllers/invoice-Controller.js

const Invoice = require("../models/Invoice");
const User = require("../models/User");
const Order = require("../models/Order");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");



// Create or Update Invoice PDF (with validation)
const createOrUpdateInvoice = async (req, res) => {
    try {
        const { user_id, order_id } = req.body;

        // Validate required fields
        if (!user_id || !order_id) {
            return res.status(400).json({ message: "user_id and order_id are required" });
        }

        //  Validate User exists
        const user = await User.findById(user_id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        //  Validate Order exists
        const order = await Order.findById(order_id);
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        //  Find uploaded PDF file
        const pdfFile = req.files?.find(f => f.fieldname === "invoice_pdf");
        if (!pdfFile) {
            return res.status(400).json({ message: "Invoice PDF file is required" });
        }

        //  Check if an invoice already exists for this user + order
        let existingInvoice = await Invoice.findOne({ user_id, order_id });

        //  Upload new PDF to S3
        const uploadedPdf = await uploadFile(pdfFile, "invoices", false);
        if (uploadedPdf.error) {
            return res.status(400).json({ message: uploadedPdf.error });
        }

        //  Update existing invoice
        if (existingInvoice) {
            // Delete old PDF from S3
            if (existingInvoice.invoice_pdf) {
                await deleteFile(existingInvoice.invoice_pdf);
            }

            // Save new PDF URL
            existingInvoice.invoice_pdf = uploadedPdf;
            await existingInvoice.save();

            res.status(200).json({
                message: "Invoice updated",
                data: existingInvoice
            });

        } else {
            //  Create new invoice
            const newInvoice = new Invoice({
                user_id,
                order_id,
                invoice_pdf: uploadedPdf,
            });

            await newInvoice.save();

            res.status(201).json({
                message: "Invoice created",
                data: newInvoice
            });
        }

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get All Invoices
const getAllInvoices = async (req, res) => {
    try {
        const invoices = await Invoice.find()
            .populate("user_id", "name email") // Customize fields as per your User model
            .populate("order_id");

        res.status(200).json({
            message: "Invoices fetched",
            data: invoices
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Invoice by ID
const getInvoiceById = async (req, res) => {
    try {
        const invoice = await Invoice.findById(req.params.id)
            .populate("user_id", "name email")
            .populate("order_id");

        if (!invoice) {
            return res.status(404).json({ message: "Invoice not found" });
        }

        res.status(200).json({
            message: "Invoice fetched",
            data: invoice
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Invoice by Order ID
const getInvoiceByOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        const invoice = await Invoice.findOne({ order_id })
            .populate("user_id", "name email")
            .populate("order_id");

        if (!invoice) {
            return res.status(404).json({ message: "Invoice not found for this order" });
        }

        res.status(200).json({
            message: "Invoice fetched",
            data: invoice
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Invoice by ID
const deleteInvoiceById = async (req, res) => {
    try {
        const invoice = await Invoice.findById(req.params.id);
        if (!invoice) {
            return res.status(404).json({ message: "Invoice not found" });
        }

        // Delete PDF from S3
        if (invoice.invoice_pdf) {
            await deleteFile(invoice.invoice_pdf);
        }

        await Invoice.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Invoice deleted",
            data: invoice
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Export all functions
module.exports = {
    createOrUpdateInvoice,
    getAllInvoices,
    getInvoiceById,
    getInvoiceByOrderId,
    deleteInvoiceById
};
