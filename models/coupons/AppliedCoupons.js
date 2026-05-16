const mongoose = require("mongoose");

const appliedCouponSchema = new mongoose.Schema({
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
        // required: true,
    },
    discount_coupon_id: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: "coupon_type",
    },
    coupon_type: {
        type: String,
        required: true,
        enum: ["ProductDiscount", "OrderDiscount", "ShippingDiscount", "BuyXgetY"],
    },
    discount_price: {
        type: Number,
        required: true,
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("AppliedCoupons", appliedCouponSchema);
