const mongoose = require("mongoose");

const shippingRateSchema = new mongoose.Schema({
    shipping_rate: {
        type: Number,
        required: true,
        min: 0
    },
    cod_charge: {
        type: Number,
        min: 0,
        default: null
    },
    status: {
        type: String,
        enum: ["Active", "Inactive"],
        default: "Active"
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("ShippingRate", shippingRateSchema);
