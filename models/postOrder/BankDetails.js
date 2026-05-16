// models/postOrder/BankDetails.js

const mongoose = require("mongoose");

const bankDetailsSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
    },
    // Each of these is required only if UPI is NOT provided
    account_holder_name: {
        type: String,
        trim: true,
        required: function () { return !this.upi_id; },
    },
    account_number: {
        type: String,
        trim: true,
        required: function () { return !this.upi_id; },
    },
    ifsc_code: {
        type: String,
        trim: true,
        uppercase: true,
        required: function () { return !this.upi_id; },
    },
    bank_name: {
        type: String,
        trim: true,
        required: function () { return !this.upi_id; },
    },
    branch_name: {
        type: String,
        default: null,
        trim: true,
    },
    // If UPI is present, the four bank fields above are not required
    upi_id: {
        type: String,
        default: null,
        trim: true,
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("BankDetails", bankDetailsSchema);
