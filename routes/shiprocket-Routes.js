// routes/shiprocket-Routes.js:-


const express = require("express");
const router = express.Router();
const {
    fetchShiprocketOrders,
    fetchShiprocketOrderByOrderId,
    cancelShiprocketOrder,
    returnShiprocketOrder,
} = require("../controllers/shiprocket-Controller");

// Fetch All orders of Shiprocket
router.get("/orders", fetchShiprocketOrders);

// Fetch Shiprocket Order by MongoDB Order ID
router.get("/order/:order_id", fetchShiprocketOrderByOrderId);

// Cancel Order by Shiprocket Order ID
router.post("/order/cancel/:id", cancelShiprocketOrder);

// Create Return Shiprocket Order
router.post("/order/return/:shiprocket_order_id", returnShiprocketOrder);

module.exports = router;
