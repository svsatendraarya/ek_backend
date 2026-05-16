const Tax = require("../models/Tax");



// Create a new tax
const createTax = async (req, res) => {
    try {
        const { tax_name, percent_of_tax } = req.body;

        // Check if tax name and percentage are undefined
        if (!tax_name || percent_of_tax === undefined) {
            return res.status(400).json({ message: "Tax name and percentage are required" });
        }

        // Check if tax already exists 
        const existingTax = await Tax.findOne({ tax_name });
        if (existingTax) {
            return res.status(400).json({ message: "Tax with this name already exists" });
        }

        // Create a new tax
        const newTax = await Tax.create({
            tax_name,
            percent_of_tax
        });

        res.status(201).json({
            message: "Tax created successfully",
            data: newTax
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all taxes
const getAllTaxes = async (req, res) => {
    try {
        const taxes = await Tax.find();

        res.status(200).json({
            message: "All taxes fetched successfully!",
            data: taxes
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get tax by ID
const getTaxById = async (req, res) => {
    try {
        const tax = await Tax.findById(req.params.id);

        if (!tax) {
            return res.status(404).json({ message: "Tax not found" });
        }

        res.status(200).json({
            message: "Tax fetched successfully!",
            data: tax
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update tax by ID
const updateTaxById = async (req, res) => {
    try {

        const { tax_name, percent_of_tax } = req.body;
    
        const existingTax = await Tax.findById(req.params.id);
        if (!existingTax) {
            return res.status(404).json({ message: "Tax not found" });
        }

        if (tax_name) {
            existingTax.tax_name = tax_name;
        }
        if (percent_of_tax !== undefined) {
            existingTax.percent_of_tax = percent_of_tax;
        }

        await existingTax.save();

        res.status(200).json({
            message: "Tax updated successfully!",
            data: existingTax
        })

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete tax by ID
const deleteTaxById = async (req, res) => {
    try {
        const taxId = req.params.id;

        const deletedTax = await Tax.findByIdAndDelete(taxId);
        if (!deletedTax) {
            return res.status(404).json({ message: "Tax not found" });
        }
        
        res.status(200).json({
            message: "Tax deleted successfully!",
            data: deletedTax
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createTax,
    getAllTaxes,
    getTaxById,
    updateTaxById,
    deleteTaxById
};