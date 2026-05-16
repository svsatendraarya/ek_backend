// models/Order.js

const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
    order_number: {
        type: Number,
        unique: true
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    cart_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Cart",
        // required: true
    },
    total_order_price: {
        type: Number,
        required: true
    },
    shipping_charge: {
        type: Number,
        default: 0
    },
    cod_charge: {
        type: Number,
        default: 0
    },
    shipping_address: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ShippingAddress",
        required: true
    },
    billing_address: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "BillingAddress",
        default: null
    },
    payment_method: {
        type: String,
        enum: ["COD", "Online Payment"],
        required: true
    },
    payment_gateway: {
        type: String,
        enum: ["Razorpay", "PhonePe", "ICICI"],
    },    
    payment_status: {
        type: String,
        enum: ["Pending", "Paid", "Failed", "Cancelled"],
        default: "Pending"
    },
    razorpay_order_id: {
        type: String,
        default: null,
    },
    payment_id: {
        type: String,
        default: null,
    },
    
    phonepe_payment_details: {
        orderId: { type: String, },
        paymentMode: { type: String,},
        transactionId: { type: String,  },
        state: { type: String, },
        amount: { type: Number, },
        raw_response: { type: Object, } // optional: store entire PhonePe response for debug
    },
    phonepe_merchant_order_id : { type: String },
    
    order_status: {
        type: String,
        enum: [
            "Pending",
            "Failed",
            "Rejected",
            "Confirmed",
            "Processing",
            "Packed",
            "Shipped",
            "Shipped Delayed",
            "Out for Delivery",
            "Delivered",
            "Cancelled",
            "Return Initiated",
            "Return Processing",
            "Return Approved",
            "Refunded"
        ],
        default: "Pending"
    },
    admin_remark: {
        type: String,
        default: null
    },
    customer_cancel_order_remark: {
        type: String,
        default: null,
    },

    applied_coupon_id: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "AppliedCoupons"
    }],
    refunds: [
        {
            refund_id: { type: String },
            gateway: { type: String, enum: ["Razorpay", "PhonePe", "ICICI", "Other"] },
            items: [
                {
                    order_item_id: { type: mongoose.Schema.Types.ObjectId, ref: "OrderItem" },
                    product_name: { type: String },
                    quantity: { type: Number },
                    refund_amount: { type: Number }
                }
            ],
            amount: { type: Number }, // Total refund amount in ₹
            currency: { type: String, default: "INR" },
            notes: { type: mongoose.Schema.Types.Mixed },
            speed_requested: { type: String },
            speed_processed: { type: String },
            status: { type: String },
            created_at: { type: Date },
        }
    ],
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Order", orderSchema);
