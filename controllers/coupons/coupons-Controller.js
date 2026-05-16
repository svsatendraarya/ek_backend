const ProductDiscount = require("../../models/coupons/ProductDiscount");
const OrderDiscount = require("../../models/coupons/OrderDiscount");
const ShippingDiscount = require("../../models/coupons/ShippingDiscount");
const BuyXgetY = require("../../models/coupons/BuyXgetY");



// Get all coupons where applies_to or buy_applies_to is "Specific Collections"
const getAllCouponsBySpecificCollections = async (req, res) => {
    try {
        // Fetch Product Discounts where applies_to is "Specific Collections"
        const productDiscounts = await ProductDiscount.find({ 
            applies_to: "Specific Collections" 
        }).lean();

        // Fetch Buy X Get Y Discounts where buy_applies_to is "Specific Collections"
        const buyXgetYDiscounts = await BuyXgetY.find({ 
            buy_applies_to: "Specific Collections"
        }).lean();

        // Combine results from both modules
        const coupons = [...productDiscounts, ...buyXgetYDiscounts];

        res.status(200).json({
            message: "Coupons fetched successfully!",
            data: coupons
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get all coupons sorted by latest created date
const getAllCoupons = async (req, res) => {
    try {
        // Fetch all discounts from respective models
        const [productDiscounts, orderDiscounts, shippingDiscounts, buyXgetYDiscounts] = await Promise.all([
            ProductDiscount.find().lean(),
            OrderDiscount.find().lean(),
            ShippingDiscount.find().lean(),
            BuyXgetY.find().lean()
        ]);

        // Combine all fetched discounts
        const allCoupons = [
            ...productDiscounts,
            ...orderDiscounts,
            ...shippingDiscounts,
            ...buyXgetYDiscounts
        ];

        // Sort by createdAt (latest first)
        allCoupons.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        res.status(200).json({
            message: "All discount coupons fetched successfully!",
            data: allCoupons
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



module.exports = {
    getAllCoupons,
    getAllCouponsBySpecificCollections
};
