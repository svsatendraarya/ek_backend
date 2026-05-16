const mongoose = require("mongoose");

const cartSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
    },
    total_cart_price: {
        type: Number,
        default: 0,
    },
    shipping_charge: {
        type: Number,
        default: 0
    },
    applied_coupon_id: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "AppliedCoupons"
    }],    
}, {
    timestamps: true,
    versionKey: false
});


module.exports = mongoose.model("Cart", cartSchema);
