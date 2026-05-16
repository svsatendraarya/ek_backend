// models/settings/UserSetting.js

const mongoose = require("mongoose");

const userSettingSchema = new mongoose.Schema({
    stock_limit: {
        type: Number,
        default: 5,
    },
}, { 
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("UserSetting", userSettingSchema);
