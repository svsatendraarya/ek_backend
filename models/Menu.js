// models/Menu.js

const mongoose = require("mongoose");

const subInnerItemSchema = new mongoose.Schema({
    label: {
        type: String,
        required: true,
        trim: true
    },
    link: {
        type: String,
        // required: true,
        trim: true
    }
}, { _id: true });

const innerItemSchema = new mongoose.Schema({
    label: {
        type: String,
        required: true,
        trim: true
    },
    link: {
        type: String,
        trim: true
    },
    image: {
        type: String,
        trim: true
    },
    image_redirect_url: {
        type: String,
        trim: true
    },
    sub_inner_items: [subInnerItemSchema]
}, { _id: true });

const menuItemSchema = new mongoose.Schema({
    label: {
        type: String,
        required: true,
        trim: true
    },
    link: {
        type: String,
        // required: true,
        trim: true
    },
    inner_items: [innerItemSchema]
}, { _id: true });

const menuSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    items: [menuItemSchema]
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Menu", menuSchema);
