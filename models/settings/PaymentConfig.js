const mongoose = require("mongoose");

// PaymentConfig Schema
const paymentConfigSchema = new mongoose.Schema({
    cod_enabled: {
        type: Boolean,
        default: true,
    },
    razorpay_enabled: {
        type: Boolean,
        default: true,
    },
    phonepe_enabled: {
        type: Boolean,
        default: true,
    },
    icici_enabled: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("PaymentConfig", paymentConfigSchema);
