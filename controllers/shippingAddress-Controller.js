// controllers/shippingAddress-Controller.js

const ShippingAddress = require("../models/ShippingAddress");
const User = require("../models/User");

// Create Shipping Address
const createShippingAddress = async (req, res) => {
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
                message: "User not found. Cannot create shipping address!"
            });
        }

        if (address_type === "Other" && (!custom_address_type || custom_address_type.trim() === "")) {
            return res.status(400).json({
                message: "Custom address type is required when 'Other' is selected."
            });
        }

        const newAddress = new ShippingAddress({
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
            message: "Shipping Address created successfully!",
            data: newAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Shipping Address of a User
const getShippingAddressByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        const shippingAddresses = await ShippingAddress.find({ user_id });
        if (!shippingAddresses.length) {
            return res.status(404).json({
                message: "No shipping addresses found for this user."
            });
        }

        res.status(200).json({
            message: "User Shipping Addresses fetched successfully!",
            data: shippingAddresses
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Shipping Address (Admin Purpose)
const getAllShippingAddresses = async (req, res) => {
    try {
        const shippingAddresses = await ShippingAddress.find();

        res.status(200).json({
            message: "All Shipping Addresses fetched successfully!",
            data: shippingAddresses
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Update Shipping Address by ID & User ID
const updateShippingAddressById = async (req, res) => {
    try {
        const { user_id, id } = req.params;
        const updateData = req.body;

        const updatedAddress = await ShippingAddress.findOneAndUpdate(
            { _id: id, user_id },
            updateData,
            { new: true }
        );

        if (!updatedAddress) {
            return res.status(404).json({ message: "Shipping address not found!" });
        }

        res.status(200).json({
            message: "Shipping Address updated successfully!",
            data: updatedAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Delete Shipping Address by ID & User ID
const deleteShippingAddressById = async (req, res) => {
    try {
        const { user_id, id } = req.params;

        const deletedAddress = await ShippingAddress.findOneAndDelete({ _id: id, user_id });
        if (!deletedAddress) {
            return res.status(404).json({ message: "Shipping address not found!" });
        }

        res.status(200).json({
            message: "Shipping Address deleted successfully!",
            data: deletedAddress
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Export the Module
module.exports = {
    createShippingAddress,
    getShippingAddressByUserId,
    getAllShippingAddresses,
    updateShippingAddressById,
    deleteShippingAddressById
};