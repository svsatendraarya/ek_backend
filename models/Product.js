const mongoose = require("mongoose");


const variantSchema = new mongoose.Schema({
    attribute_id: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductAttribute", // Reference to Variant Model
        required: true,
    }],
    price: {
        type: Number,
        required: true,
    },
    compare_price: {
        type: Number,
        required: true,
    },
    variant_status: {
        type: String,
        enum: ["Active", "Inactive"],
        default: "Active",
    },
    variant_stock_availability: {
        type: Number,
        required: true,
    },
    sku: {
        type: String,
        // required: true,
    },
    image: {
        type: String,
        required: true,
    },
    gallery_image: {
        type: [String],
    },
});


const productSchema = new mongoose.Schema({
    product_type: {
        type: String,
        required: true,
        enum: ["Simple Product", "Variable Product"],
    },
    product_name: {
        type: String,
        required: function () {
            return this.product_type !== undefined; // Required for both product types
        },
    },
    category_id: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
        required: function () {
            return this.product_type !== undefined;
        },
    }],
    sub_category_id: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
    }],
    description: {
        type: String,
        required: function () {
            return this.product_type !== undefined; // Required for both product types
        },
    },
    sort_description: {
        type: String,
        // required: true,
    },
    weight: {
        type: Number,
    },
    dimensions: {
        length: { type: Number },
        width: { type: Number },
        height: { type: Number }
    },    
    fit_product: {
        type: String,
        enum: ["RUNS SMALL", "TRUE TO SIZE", "RUNS LARGE"],
        // required: true,
        // default: "TRUE TO SIZE",
    },
    shipping_rate: {
        type: Number,
        default: 0,
    },
    reorder_stock: {
        type: Number,
        default: 0,
    },
    size_chart_image: {
        type: String,
    },
    meta_title: {
        type: String,
    },
    meta_description: {
        type: String,
    },
    meta_keywords: {
        type: [String],
    },

    returnable: {
        type: Boolean,
        default: false,
    },
    exchangeable: {
        type: Boolean,
        default: false,
    },
    hsn_code: {
        type: String,
        trim: true,
    },

    image: {
        type: String,
        required: function () {
            return this.product_type === "Simple Product";
        },
    },
    // gallery_image: {
    //     type: [String],
    //     // required: function () {
    //     //     return this.product_type === "Simple Product";
    //     // },
    // },
    gallery_image:[{
        type: String,
    }],
    price: {
        type: Number,
        required: function () {
            return this.product_type === "Simple Product";
        },
    },
    compare_price: {
        type: Number,
        required: function () {
            return this.product_type === "Simple Product";
        },
    },
    sku: {
        type: String,
        // required: function () {
        //     return this.product_type === "Simple Product";
        // },
    },
    stock_availability: {
        type: Number,
        required: function () {
            return this.product_type === "Simple Product";
        },
    },
    status: {
        type: String,
        enum: ["Active", "Inactive"],
        required: function () {
            return this.product_type === "Simple Product";
        },
    },
    product_visibility: {
        type: String,
        enum: ["Visible", "Archived"], // Soft Delete will use "Archived"
        default: "Visible"
    },
    tax_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tax",
    },
    product_variants: {
        type: [variantSchema],
        required: function () {
            return this.product_type === "Variable Product";
        },
    },
}, {
    timestamps: true,
    versionKey: false,
});


module.exports = mongoose.model("Product", productSchema);
