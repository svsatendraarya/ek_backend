// routes/shippingAddress-Routes.js

const express = require("express");
const router = express.Router();
const {
    createShippingAddress,
    getShippingAddressByUserId,
    getAllShippingAddresses,
    updateShippingAddressById,
    deleteShippingAddressById
} = require("../controllers/shippingAddress-Controller");



// Create a new Shipping Address
router.post("/", createShippingAddress);

// Get All Shipping Addresses (Admin Purpose)
router.get("/", getAllShippingAddresses);

// Get Shipping Addresses by User ID
router.get("/:user_id", getShippingAddressByUserId);

// Update Shipping Address by ID & User ID
router.put("/:user_id/:id", updateShippingAddressById);

// Delete Shipping Address by ID & User ID
router.delete("/:user_id/:id", deleteShippingAddressById);


// Export the module 
module.exports = router;