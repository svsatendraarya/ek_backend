const mongoose = require("mongoose");

const sizeChartSchema = new mongoose.Schema({
    chart_image: {
        type: String,
        required: true,
    },
    product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
    },
    category_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
        default: null,
    }
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("SizeChart", sizeChartSchema);
