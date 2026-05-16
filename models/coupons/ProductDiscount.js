const mongoose = require("mongoose");

const productDiscountSchema = new mongoose.Schema({
    discount_category: {
        type: String,
        required: true,
        enum: ["Product Discount"]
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
    discount_type: {
        type: String,
        enum: ["Percentage", "Fixed Amount"],
        required: true
    },
    discount_value: {
        type: Number,
        required: true
    },
    applies_to: {
        type: String,
        enum: ["Specific Products", "Specific Collections"],
        required: true
    },
    applicable_collections: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
        required: function () {
            return this.applies_to === "Specific Collections";
        }
    }],
    applicable_products: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: function () {
            return this.applies_to === "Specific Products";
        }
    }],
    once_per_order: {
        type: Boolean,
        default: false
    },
    minimum_purchase_requirements: {
        type: String,
        enum: ["No Minimum Requirements", "Minimum Purchase Amount", "Minimum Quantity of Items"],
        required: true
    },
    minimum_purchase_amount: {
        type: Number,
        required: function () {
            return this.minimum_purchase_requirements === "Minimum Purchase Amount";
        }
    },
    minimum_quantity: {
        type: Number,
        required: function () {
            return this.minimum_purchase_requirements === "Minimum Quantity of Items";
        }
    },
    eligibility: {
        type: String,
        enum: ["All Customers", "Specific Customers"],
        required: function () {
            return this.method === "Discount Code";
        }
    },
    specific_customers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: function () {
            return this.eligibility === "Specific Customers";
        }
    }],
    max_discount_uses: {
        type: Number,
        default: null
    },
    used_count: {
        type: Number,
        default: 0
    },
    limit_per_customer: {
        type: Boolean,
        default: false
    },
    combinations: {
        can_combine_with_product_discounts: {
            type: Boolean,
            default: false
        },
        can_combine_with_shipping_discounts: {
            type: Boolean,
            default: false
        }
    },
    start_date: {
        type: Date,
        required: true
    },
    end_date: {
        type: Date,
        default: null
    },
    discount_coupon_status: {
        type: String,
        enum: ["Active", "Inactive"],
        default: "Active"
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("ProductDiscount", productDiscountSchema);
