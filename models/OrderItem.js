// models/OrderItem.js

const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
    order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        required: true
    },
    product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },
    variant_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        default: null
    },
    quantity: {
        type: Number,
        required: true,
        min: 1
    },
    price: {
        type: Number,
        required: true
    },
    total_item_price: {
        type: Number,
        required: true
    },
    tax_name: {
        type: String,
        default: null,
    },
    percent_of_tax: {
        type: Number,
        default: 0,
    },
    hsn_code: {
        type: String,
        default: null,
    },
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("OrderItem", orderItemSchema);
