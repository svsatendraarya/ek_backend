const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        unique: true,
        required: true
    },
    phone_number: {
        type: String,
        required: true
    },
    password: {
        type: String,
        required: true
    },
    address: {
        type: String,
        // required: true
    },
    user_role: {
        type: String,
        enum: ["Admin", "Customer", "Product Manager", "Content Admin", "Order Manager", "Inventory Manager", "Backend Manager"],
        required: true
    },
    account_status: {
        type: String,
        default: "ACTIVE",
        enum: ["ACTIVE", "INACTIVE", "BLOCKED", "DEACTIVATE"],
    },
    dob_date: {
        type: Date,
        required: false,
    },
    anniversary_date: {
        type: Date,
        required: false,
    },
    resetPasswordToken: {
        type: String,
        required: false,
    },
    resetPasswordExpire: {
        type: Date,
        required: false,
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("User", userSchema);