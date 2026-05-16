const mongoose = require("mongoose");

const taxSchema = new mongoose.Schema({
    tax_name: {
        type: String,
        required: true,
        unique: true,
        trim: true,
    },
    percent_of_tax: {
        type: Number,
    required: true,
        min: 0,
    },
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Tax", taxSchema);
