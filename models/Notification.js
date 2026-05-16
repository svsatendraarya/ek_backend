const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    type: {
        type: String,
        enum: ["Order", "Promotion", "System", "Product", "Payment", "Refund" ], // customize as needed
        required: true
    },
    message: {
        type: String,
        required: true
    },
    targetUrl: {
        type: String,
        default: null
    },
    priority: {
        type: String,
        enum: ["High", "Medium", "Low"],
        default: "Medium"
    },
    isRead: {
        type: Boolean,
        default: false
    },
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Notification", notificationSchema);
