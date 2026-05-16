const express = require("express");
const router = express.Router();
const {
    createBillingAddress,
    getBillingAddressByUserId,
    getAllBillingAddresses,
    updateBillingAddressById,
    deleteBillingAddressById
} = require("../controllers/billingAddress-Controller");



// Create a new Billing Address
router.post("/", createBillingAddress);

// Get All Billing Addresses (Admin Purpose)
router.get("/", getAllBillingAddresses);

// Get Billing Addresses by User ID
router.get("/:user_id", getBillingAddressByUserId);

// Update Billing Address by ID & User ID
router.put("/:user_id/:id", updateBillingAddressById);

// Delete Billing Address by ID & User ID
router.delete("/:user_id/:id", deleteBillingAddressById);


// Export the module 
module.exports = router;
