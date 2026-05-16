const ShippingRate = require("../models/ShippingRate");
const Cart = require("../models/Cart");
const CartItem = require("../models/CartItem");


// Helper: Recompute shipping_charge + total_cart_price for ALL carts using latest Active ShippingRate
const recomputeAllCartsShipping = async () => {
    const active = await ShippingRate.findOne({ status: "Active" }).sort({ createdAt: -1 });
    const shipping_rate = active ? Number(active.shipping_rate || 0) : 0;

    // Aggregate items total per cart
    const totals = await CartItem.aggregate([
        {
            $group: {
                _id: "$cart_id",
                itemsTotal: { $sum: { $ifNull: ["$total_item_price", 0] } }
            }
        }
    ]);

    const totalsMap = new Map();
    totals.forEach(t => totalsMap.set(String(t._id), Number(t.itemsTotal || 0)));

    const carts = await Cart.find().select("_id").lean();

    const ops = carts.map(c => {
        const id = String(c._id);
        const itemsTotal = totalsMap.get(id) || 0;

        // Same free shipping rule (1000)
        const shippingCharge = itemsTotal < 1000 ? shipping_rate : 0;
        const finalTotal = itemsTotal + shippingCharge;

        return {
            updateOne: {
                filter: { _id: c._id },
                update: {
                    $set: {
                        total_cart_price: finalTotal,
                        shipping_charge: shippingCharge
                    }
                }
            }
        };
    });

    if (ops.length > 0) {
        const res = await Cart.bulkWrite(ops, { ordered: false });
        return {
            matched: res.matchedCount || 0,
            modified: res.modifiedCount || 0,
            totalCarts: carts.length
        };
    }
    return { matched: 0, modified: 0, totalCarts: carts.length };
};



// Create a new shipping rate
const createShippingRate = async (req, res) => {
    try {
        const { shipping_rate, cod_charge, status } = req.body;

        // Validate required field
        if (shipping_rate == null) {
            return res.status(400).json({ message: "Shipping rate is required" });
        }

        // Create new rate
        const newRate = await ShippingRate.create({
            shipping_rate,
            cod_charge,
            status
        });

        // Reprice all carts after rate change
        const carts_repriced = await recomputeAllCartsShipping();

        res.status(201).json({
            message: "Shipping rate created successfully",
            data: newRate,
            carts_repriced
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get all shipping rates
const getAllShippingRates = async (req, res) => {
    try {
        const rates = await ShippingRate.find();

        res.status(200).json({
            message: "All shipping rates fetched successfully!",
            data: rates
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get shipping rate by ID
const getShippingRateById = async (req, res) => {
    try {
        const rate = await ShippingRate.findById(req.params.id);

        if (!rate) {
            return res.status(404).json({ message: "Shipping rate not found" });
        }

        res.status(200).json({
            message: "Shipping rate fetched successfully!",
            data: rate
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update shipping rate by ID
const updateShippingRateById = async (req, res) => {
    try {
        // Extract fields
        const { shipping_rate, cod_charge, status } = req.body;

        // Find and update in one query
        const updatedRate = await ShippingRate.findByIdAndUpdate(
            req.params.id,
            { shipping_rate, cod_charge, status },
            { new: true, runValidators: true }
        );

        if (!updatedRate) {
            return res.status(404).json({ message: "Shipping rate not found" });
        }

        // Reprice all carts after rate update
        const carts_repriced = await recomputeAllCartsShipping();

        res.status(200).json({
            message: "Shipping rate updated successfully!",
            data: updatedRate,
            carts_repriced
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete shipping rate by ID
const deleteShippingRateById = async (req, res) => {
    try {
        const deleted = await ShippingRate.findByIdAndDelete(req.params.id);

        if (!deleted) {
            return res.status(404).json({ message: "Shipping rate not found" });
        }

        // Reprice all carts after delete (active pick may change)
        const carts_repriced = await recomputeAllCartsShipping();

        res.status(200).json({
            message: "Shipping rate deleted successfully!",
            data: deleted,
            carts_repriced
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Exports Module
module.exports = {
    createShippingRate,
    getAllShippingRates,
    getShippingRateById,
    updateShippingRateById,
    deleteShippingRateById
};
