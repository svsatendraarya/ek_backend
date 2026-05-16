const mongoose = require("mongoose");

const announcementSchema = new mongoose.Schema({
    sales_name: {
        type: String,
        required: true,
        trim: true
    },
    start: {
        type: Date,
        required: true
    },
    end: {
        type: Date,
        required: true
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Announcement", announcementSchema);
