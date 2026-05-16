const GlobalCurrency = require("../models/GlobalCurrency");



// Create a new currency
const createGlobalCurrency = async (req, res) => {
    try {
        const {
            global_currency_name,
            global_currency_value,
            global_currency_symbol,
        } = req.body;

        // Validate required fields (allow 0 as valid number)
        if (
            !global_currency_name?.trim() ||
            !Number.isFinite(global_currency_value) ||
            !global_currency_symbol?.trim()
        ) {
            return res.status(400).json({ message: "Required fields missing" });
        }

        // Save the new currency
        const newCurrency = new GlobalCurrency({
            global_currency_name,
            global_currency_value,
            global_currency_symbol,
        });

        await newCurrency.save();

        res.status(201).json({
            message: "Currency created successfully",
            data: newCurrency,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all currencies
const getAllGlobalCurrencies = async (req, res) => {
    try {
        // Fetch all currencies
        const currencies = await GlobalCurrency.find();

        res.status(200).json({
            message: "Currencies fetched successfully",
            data: currencies,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get specific currency by ID
const getGlobalCurrencyById = async (req, res) => {
    try {
        // Fetch currency by ID
        const currency = await GlobalCurrency.findById(req.params.id);

        if (!currency) {
            return res.status(404).json({ message: "Currency not found" });
        }

        res.status(200).json({
            message: "Currency fetched successfully",
            data: currency,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update currency by ID
const updateGlobalCurrencyById = async (req, res) => {
    try {
        const {
            global_currency_name,
            global_currency_value,
            global_currency_symbol,
        } = req.body;

        const currency = await GlobalCurrency.findByIdAndUpdate(
            req.params.id,
            {
                global_currency_name,
                global_currency_value,
                global_currency_symbol,
            },
            { new: true }
        );

        if (!currency) {
            return res.status(404).json({ message: "Currency not found" });
        }

        res.status(200).json({
            message: "Currency updated successfully",
            data: currency,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete currency by ID
const deleteGlobalCurrencyById = async (req, res) => {
    try {
        // Delete currency by ID
        const currency = await GlobalCurrency.findByIdAndDelete(req.params.id);

        if (!currency) {
            return res.status(404).json({ message: "Currency not found" });
        }

        res.status(200).json({
            message: "Currency deleted successfully",
            data: currency,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export all functions
module.exports = {
    createGlobalCurrency,
    getAllGlobalCurrencies,
    getGlobalCurrencyById,
    updateGlobalCurrencyById,
    deleteGlobalCurrencyById,
};
