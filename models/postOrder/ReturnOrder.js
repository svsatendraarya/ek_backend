// models/postOrder/ReturnOrder.js

const mongoose = require("mongoose");

const returnOrderSchema = new mongoose.Schema({
    order_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        required: true,
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    order_item_ids: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "OrderItem",
        required: true,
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

    // Link to saved bank details when order is COD
    bank_details_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "BankDetails",
        default: null,
    },

    // Immutable snapshot of bank/UPI details captured at return creation time
    bank_details_snapshot: {
        type: new mongoose.Schema({
            mode: { 
                type: String, 
                enum: ["UPI", "BANK"], 
                default: "BANK",
                required: true 
            },
            // UPI path
            upi_id: { type: String, default: null, trim: true },
            // Bank path
            account_holder_name: { type: String, default: null, trim: true },
            account_number: { type: String, default: null, trim: true },
            ifsc_code: { type: String, default: null, trim: true, uppercase: true },
            bank_name: { type: String, default: null, trim: true },
            branch_name: { type: String, default: null, trim: true },
        }, { _id: false }),
        default: null,
    },

    // Admin flow / status tracking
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
            "Refund Initiated",
            "Refund Completed"
        ],
        default: "Request Initiated"
    },
    admin_remark: {
        type: String,
        default: null,
        trim: true,
    },

    // Reverse pickup tracking (if applicable)
    pickup_tracking_id: {
        type: String,
        default: null,
        trim: true,
    },
    pickup_scheduled_at: {
        type: Date,
        default: null,
    },

    // Warehouse / QC details
    warehouse_received_at: {
        type: Date,
        default: null,
    },
    qc_result: {
        type: String,
        enum: ["Passed", "Failed"],
        default: null,
    },
    qc_remark: {
        type: String,
        default: null,
        trim: true,
    },

    // Refund audit snapshot (overall)
    refund_amount: {
        type: Number,
        default: 0,
    },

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

    // Extra refund components (shipping / cod)
    // refund_components: {
    //     type: new mongoose.Schema({
    //         shipping_refund: { type: Number, default: 0 },
    //         cod_charge_refund: { type: Number, default: 0 }
    //     }, { _id: false }),
    //     default: { shipping_refund: 0, cod_charge_refund: 0 }
    // },

    // Gateway snapshot(s) for this return (PG or manual COD)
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

}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("ReturnOrder", returnOrderSchema);
