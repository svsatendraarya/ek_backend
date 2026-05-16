const mongoose = require("mongoose");

const completeLookSchema = new mongoose.Schema({
    product_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },
    complete_look_products_id: {
        type: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Product",
                required: true
            }
        ],
        validate: {
            validator: function (value) {
                return value.length >= 2 && value.length <= 4;
            },
            message: "Complete look must contain between 2 and 4 products"
        }
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("CompleteLook", completeLookSchema);
