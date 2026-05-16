const Product = require("../models/Product");
const OrderItem = require("../models/OrderItem");

const restoreStockForCancelledOrRejectedOrder = async (orderId) => {
    try {
        const orderItems = await OrderItem.find({ order_id: orderId });

        for (const item of orderItems) {
            const product = await Product.findById(item.product_id);
            if (!product) continue;

            if (product.product_type === "Simple Product") {
                // Restore stock to stock_availability
                product.stock_availability += item.quantity;
                await product.save();
            }

            if (product.product_type === "Variable Product" && item.variant_id) {
                const variantIndex = product.product_variants.findIndex(
                    (v) => v._id.toString() === item.variant_id.toString()
                );
                if (variantIndex !== -1) {
                    product.product_variants[variantIndex].variant_stock_availability += item.quantity;
                    await product.save();
                }
            }
        }
    } catch (error) {
        console.error("Error restoring stock for cancelled/rejected order:", error);
    }
};

module.exports = restoreStockForCancelledOrRejectedOrder;
