const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema({
    cart_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Cart",  // Links each item to a cart
        required: true
    },
    product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: function () {
            return !this.variant_id;
        }
    },
    variant_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: function () {
            return !this.product_id;
        }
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
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("CartItem", cartItemSchema);
