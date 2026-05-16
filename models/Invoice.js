// models/Invoice.js

const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        required: true,
    },
    invoice_pdf: {
        type: String,
        required: true,
    },
}, {
    timestamps: true,
    versionKey: false,
    unique: true,
});

// Ensure user_id + order_id combination is unique (1 invoice per order per user)
invoiceSchema.index({ user_id: 1, order_id: 1 }, { unique: true });

module.exports = mongoose.model("Invoice", invoiceSchema);
