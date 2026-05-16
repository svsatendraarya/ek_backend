// models/postOrder/ExchangeOrder.js:-

const mongoose = require("mongoose");

const exchangeOrderSchema = new mongoose.Schema({
    original_order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        required: true,
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    original_order_item_ids: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "OrderItem",
        required: true,
    }],
    replacement_order_items: [{
        product_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        variant_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            default: null,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1
        }
    }],
    reason: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        default: null,
        trim: true,
    },
    images: [{
        type: String,
    }],

    // Admin flow/ status tracking
    status: {
        type: String,
        enum: [
            "Request Initiated",
            "Request Accepted",
            "Request Rejected",
            "Pickup Scheduled",
            "QC In Progress",
            "QC Passed",
            "QC Failed",
            "Replacement Pending",
            "Refund Pending",
            "Replacement Created",
            "Replacement Shipped",
            "Replacement Delivered",
            "Exchange Closed",
            "Exchange Cancelled"
        ],
        default: "Request Initiated",
    },
    admin_remark: {
        type: String,
        default: null,
        trim: true,
    },

    // COD bank details snapshot
    bank_details_snapshot: {
        type: new mongoose.Schema({
            mode: { 
                type: String, 
                enum: ["UPI", "BANK"], 
                default: "BANK",
                required: true 
            },
            upi_id: { type: String, default: null, trim: true },
            account_holder_name: { type: String, default: null, trim: true },
            account_number: { type: String, default: null, trim: true },
            ifsc_code: { type: String, default: null, trim: true, uppercase: true },
            bank_name: { type: String, default: null, trim: true },
            branch_name: { type: String, default: null, trim: true },
        }, { _id: false }),
        default: null,
    },

    // Reverse pickup tracking
    pickup_tracking_id: { type: String, default: null },
    pickup_scheduled_at: { type: Date, default: null },

    // Warehouse / QC
    warehouse_received_at: { type: Date, default: null },
    qc_result: { type: String, enum: ["Passed", "Failed", null], default: null },
    qc_remark: { type: String, default: null, trim: true },

    // Difference amount settlement
    difference_amount: {
        type: Number,
        default: 0,
    },
    difference_settled: { 
        type: Boolean,
        default: false 
    },

    // Link to replacement order
    replacement_order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        default: null,
    },

    // PRICING SNAPSHOT  
    replacement_pricing_snapshot: {
        type: [
            new mongoose.Schema({
                product_id: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
                variant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
                product_name: { type: String, default: null, trim: true },
                quantity: { type: Number, default: 0 },
                unit_price: { type: Number, default: 0 },
                line_total: { type: Number, default: 0 }
            }, { _id: false })
        ],
        default: []
    },

    // PRICING TOTALS  
    original_items_net_paid_total: { type: Number, default: 0 },
    replacement_items_total: { type: Number, default: 0 },

    // REPLACEMENT ORDER EXTERNAL REFERENCE (if created shiproket order outside)
    external_replacement_reference: { type: String, default: null, trim: true },

    // ADD: refund audit (ReturnOrder style)
    refund_amount: { type: Number, default: 0 },

    // Per-item breakup: line_total, discount_apportioned, net_refund
    refund_allocation: {
        type: [
            new mongoose.Schema({
                order_item_id: { type: mongoose.Schema.Types.ObjectId, ref: "OrderItem" },
                line_total: { type: Number },
                discount_apportioned: { type: Number },
                net_refund: { type: Number }
            }, { _id: false })
        ],
        default: []
    },

    // REFUND GATEWAY SNAPSHOTS 
    refund_gateway_records: {
        type: [
            new mongoose.Schema({
                refund_id: { type: String },
                gateway: { type: String, enum: ["Razorpay", "PhonePe", "ICICI", "Other"] },
                items: [{
                    order_item_id: { type: mongoose.Schema.Types.ObjectId, ref: "OrderItem" },
                    product_name: { type: String },
                    quantity: { type: Number },
                    refund_amount: { type: Number }
                }],
                amount: { type: Number },
                currency: { type: String, default: "INR" },
                notes: { type: mongoose.Schema.Types.Mixed },
                speed_requested: { type: String },
                speed_processed: { type: String },
                status: { type: String },
                created_at: { type: Date }
            }, { _id: false })
        ],
        default: []
    },

    confirmed_next_step: {
        type: String,
        enum: ["REPLACEMENT", "REFUND", null],
        default: null
    },

}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("ExchangeOrder", exchangeOrderSchema);
