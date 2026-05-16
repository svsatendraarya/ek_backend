const mongoose = require('mongoose');

const supportSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
    },
    ticket_number: {
        type: String,
        required: true,
        unique: true,
    },
    subject: {
        type: String,
        required: true,
    },
    category: {
        type: String,
        enum: [
            "General Inquiry",
            "Order Issue",
            "Product Question",
            "Return/Refund",
            "Technical Support",
            "Product",
            "Shipping",
            "Payment",
            "Other"
        ],
        default: "Other",        
    },

    // conversation array to store all user/admin messages
    conversation: [
        {
            sender: { type: String, enum: ["user", "admin"], required: true },
            message: { type: String, required: true },
            createdAt: { type: Date, default: Date.now }
        }
    ],

    attachments: [{
        type: String,
        default: []
    }],
    status: {
        type: String,
        enum: ["Open", "In Progress", "Resolved", "Rejected", "Closed"],
        default: "Open",
    },
    priority: {
        type: String,
        enum: ["Low", "Medium", "High"],
        default: "Medium",
    },

}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("CustomerSupport", supportSchema);
