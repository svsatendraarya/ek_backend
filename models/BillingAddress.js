const mongoose = require("mongoose");

const billingAddressSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    address_type: {
        type: String,
        required: true,
        enum: ["Home", "Office", "Other"],
    },
    custom_address_type: {
        type: String,
        trim: true,
        required: function () {
            return this.address_type === "Other";
        }
    },
    address_name: {
        type: String,
        required: true,
        trim: true
    },
    street: {
        type: String,
        required: true
    },
    address_2: {
        type: String,
        trim: true
    },
    landmark: {
        type: String,
        trim: true
    },
    city: {
        type: String,
        required: true
    },
    state: {
        type: String,
        required: true
    },
    pincode: {
        type: String,
        required: true,
        match: /^[A-Za-z0-9\s\-]{3,10}$/, // Supports international postal codes
        trim: true
    },
    country: {
        type: String,
        required: true,
        default: "India"
    },
    phone_number: {
        type: String,
        required: true,
        match: /^\+[1-9]\d{7,14}$/  // International format with country code
    },
    alternative_phone_number: {
        type: String,
        match: /^\+[1-9]\d{7,14}$/  // Optional field with same validation
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("BillingAddress", billingAddressSchema);
