const express = require("express");
const router = express.Router();

const {
  getPaymentConfig,
  updatePaymentConfig,
} = require("../../controllers/settings/paymentConfig-Controller");

// Fetch current payment configuration
router.get("/", getPaymentConfig);

// Update payment configuration
router.put("/", updatePaymentConfig);

module.exports = router;
