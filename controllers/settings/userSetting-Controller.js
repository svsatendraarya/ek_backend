const UserSetting = require("../../models/settings/UserSetting");

// GET global stock_limit
const getUserStockLimit = async (req, res) => {
    try {
        const setting = await UserSetting.findOne();

        if (!setting) {
            return res.status(404).json({ message: "No stock limit set yet." });
        }

        res.status(200).json({
            message: "Stock limit fetched successfully.",
            stock_limit: setting.stock_limit,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// PUT global stock_limit (create if not exists, update if exists)
const updateUserStockLimit = async (req, res) => {
    try {
        const { stock_limit } = req.body;

        if (typeof stock_limit === "undefined") {
            return res.status(400).json({ message: "stock_limit is required." });
        }

        const updatedSetting = await UserSetting.findOneAndUpdate(
            {},
            { stock_limit },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        res.status(200).json({
            message: "Stock limit updated successfully.",
            stock_limit: updatedSetting.stock_limit,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getUserStockLimit,
    updateUserStockLimit,
};
