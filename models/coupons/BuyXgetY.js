// models/coupons/BuyXgetY.js

const mongoose = require("mongoose");

const buyXgetYSchema = new mongoose.Schema({
    // Basic Coupon Info
    discount_category: {
        type: String,
        required: true,
        enum: ["Buy X Get Y"]
    },
    method: {
        type: String,
        enum: ["Discount Code", "Automatic Discount"],
        required: true
    },
    title: {
        type: String,
        required: function () {
            return this.method === "Automatic Discount";
        }
    },
    code: {
        type: String,
        required: function () {
            return this.method === "Discount Code";
        },
        unique: true,
        sparse: true
    },
    coupon_description: {
        type: String,
        required: false,
        trim: true
    },

    // Buy (X) Logic
    buy_condition: {
        // e.g. "Minimum quantity of items" or "Minimum purchase amount"
        type: String,
        enum: ["Minimum quantity of items", "Minimum purchase amount"],
        required: true
    },
    buy_applies_to: {
        // "Specific Products" or "Specific Collections"
        type: String,
        enum: ["Specific Products", "Specific Collections"],
        required: true
    },
    buy_products: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: function () {
            return this.buy_applies_to === "Specific Products";
            }
        }
    ],
    buy_collections: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ProductCategory",
            required: function () {
                return this.buy_applies_to === "Specific Collections";
            }
        }
    ],
    buy_quantity: {
        type: Number,
        required: function () {
            return this.buy_condition === "Minimum quantity of items";
        }
    },
    buy_amount: {
        // numeric value: either the number of items or the purchase amount
        type: Number,
        required: function () {
            return this.buy_condition === "Minimum purchase amount";
        }
    },


    // Get (Y) Logic
    get_quantity: {
        // how many items the customer gets
        type: Number,
        required: true
    },
    get_applies_to: {
        // "Specific Products" or "Specific Collections"
        type: String,
        enum: ["Specific Products", "Specific Collections"],
        required: true
    },
    get_products: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: function () {
            return this.get_applies_to === "Specific Products";
            }
        }
    ],
    get_collections: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ProductCategory",
            required: function () {
                return this.get_applies_to === "Specific Collections";
            }
        }
    ],
    get_discount_type: {
        // how the Y items are discounted: "Percentage", "Fixed", or "Free"
        type: String,
        enum: ["Percentage", "Fixed", "Free"],
        required: true
    },
    get_discount_value: {
        // numeric discount value if discount_type is "Percentage" or "Fixed"
        type: Number,
        required: function () {
            return this.get_discount_type === "Percentage" || this.get_discount_type === "Fixed";
        }
    },

    // Usage Limits
    max_uses_per_order: {
        type: Number,
        required: true
    },
    max_discount_uses: {
        // total times this discount can be used overall
        type: Number,
        required: true
    },
    used_count: {
        type: Number,
        default: 0
    },
    limit_per_customer: {
        type: Boolean,
        default: false
    },
    // Eligibility
    eligibility: {
        type: String,
        enum: ["All Customers", "Specific Customers"],
        required: function () {
            return this.method === "Discount Code";
        }
    },
    specific_customers: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: function () {
                return this.eligibility === "Specific Customers";
            }
        }
    ],

    // Combinations
    combinations: {
        can_combine_with_product_discounts: {
            type: Boolean,
            default: false
        },
        can_combine_with_order_discounts: {
            type: Boolean,
            default: false
        },
        can_combine_with_shipping_discounts: {
            type: Boolean,
            default: false
        }
    },

    // Active Dates
    start_date: {
        type: Date,
        required: true
    },
    end_date: {
        type: Date,
        default: null
    },

    // Status
    discount_coupon_status: {
        type: String,
        enum: ["Active", "Inactive"],
        default: "Active"
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("BuyXgetY", buyXgetYSchema);
