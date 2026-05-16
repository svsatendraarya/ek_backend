const mongoose = require("mongoose");

const globalCurrencySchema = new mongoose.Schema({
    global_currency_name: {
        type: String,
        required: true,
        trim: true,
    },
    global_currency_value: {
        type: Number,
        required: true,
    },
    global_currency_symbol: {
        type: String,
        required: true,
        trim: true,
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("GlobalCurrency", globalCurrencySchema);
