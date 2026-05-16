const BillingAddress = require("../models/BillingAddress");
const User = require("../models/User");



// Create Billing Address
const createBillingAddress = async (req, res) => {
    try {
        const {
            user_id,
            address_type,
            custom_address_type,
            address_name,
            street,
            address_2,
            landmark,
            city,
            state,
            pincode,
            country,
            phone_number,
            alternative_phone_number
        } = req.body;

        if (!user_id || !address_type || !address_name || !street || !city || !state || !pincode || !phone_number) {
            return res.status(400).json({
                message: "All required fields must be filled!"
            });
        }

        // Check if the User Exists
        const userExists = await User.findById(user_id);
        if (!userExists) {
            return res.status(404).json({
                message: "User not found. Cannot create billing address!"
            });
        }

        if (address_type === "Other" && (!custom_address_type || custom_address_type.trim() === "")) {
            return res.status(400).json({
                message: "Custom address type is required when 'Other' is selected."
            });
        }

        const newAddress = new BillingAddress({
            user_id,
            address_type,
            custom_address_type: address_type === "Other" ? custom_address_type : undefined,
            address_name,
            street,
            address_2,
            landmark,
            city,
            state,
            pincode,
            country: country || "India",
            phone_number,
            alternative_phone_number
        });

        await newAddress.save();

        res.status(201).json({
            message: "Billing Address created successfully!",
            data: newAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Billing Addresses of a User
const getBillingAddressByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        const billingAddresses = await BillingAddress.find({ user_id });
        if (!billingAddresses.length) {
            return res.status(404).json({
                message: "No billing addresses found for this user."
            });
        }

        res.status(200).json({
            message: "User Billing Addresses fetched successfully!",
            data: billingAddresses
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Get All Billing Addresses (Admin Purpose)
const getAllBillingAddresses = async (req, res) => {
    try {
        const billingAddresses = await BillingAddress.find();

        res.status(200).json({
            message: "All Billing Addresses fetched successfully!",
            data: billingAddresses
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Update Billing Address by ID & User ID
const updateBillingAddressById = async (req, res) => {
    try {
        const { user_id, id } = req.params;
        const updateData = req.body;

        const updatedAddress = await BillingAddress.findOneAndUpdate(
            { _id: id, user_id },
            updateData,
            { new: true }
        );

        if (!updatedAddress) {
            return res.status(404).json({ message: "Billing address not found!" });
        }

        res.status(200).json({
            message: "Billing Address updated successfully!",
            data: updatedAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Delete Billing Address by ID & User ID
const deleteBillingAddressById = async (req, res) => {
    try {
        const { user_id, id } = req.params;

        const deletedAddress = await BillingAddress.findOneAndDelete({ _id: id, user_id });
        if (!deletedAddress) {
            return res.status(404).json({ message: "Billing address not found!" });
        }

        res.status(200).json({
            message: "Billing Address deleted successfully!",
            data: deletedAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Export the Module
module.exports = {
    createBillingAddress,
    getBillingAddressByUserId,
    getAllBillingAddresses,
    updateBillingAddressById,
    deleteBillingAddressById
};
