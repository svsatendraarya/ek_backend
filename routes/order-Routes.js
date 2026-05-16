// routes/order-Routes.js:-

const express = require("express");
const router = express.Router();

const {
    initiatePhonePePayment,
    phonePeCallback,
    fetchAllPhonePeTransactions,
    refundPhonePePayment,
} = require("../controllers/paymentGateway/phonepePG-Controller");

const {
    productCheckout,
    updateOrderStatus,
    getAllOrders,
    getOrderByOrderId,
    getOrdersByUserId,
    userCancelOrderById
} = require("../controllers/order-Controller");

const {
    verifyRazorpayPayment,
    initiateRazorpayRefund,
    markPaymentFailed,
    fetchRazorpayOrders, 
    fetchRazorpayOrderByMongoOrderId,
} = require("../controllers/paymentGateway/razorPayPG-Controller");




// Order Routes

router.post("/checkout", productCheckout); // Initiate Product Checkout (Before Payment)

// ******** Razorpay Integration **********
// Razorpay Payment Success Verification Route
router.post("/razorpay-payment-verify", verifyRazorpayPayment);

// Razorpay Payment Failure Handling Route
router.post("/payment-failed", markPaymentFailed);

// Razorpay Refund Initiation Route
router.post("/razorpay-refund", initiateRazorpayRefund);

router.get("/razorpay-orders", fetchRazorpayOrders);

// Fetch Razorpay Order by MongoDB Order ID
router.get("/razorpay-orders/:order_id", fetchRazorpayOrderByMongoOrderId);

// ******** PhonePe Integration Route **********

// router.post("/phonepe-initiate", initiatePhonePePaymentHandler);
router.post("/phonepe/initiate", initiatePhonePePayment);

// PhonePe Callback payment verification route
router.post("/phonepe-callback", phonePeCallback);

// Fetch all PhonePe transactions
router.get("/phonepe-transactions", fetchAllPhonePeTransactions);

// Refund From Phone-Pe
router.post("/phonepe-refund", refundPhonePePayment);


// ********** ICICI Integration **********



// Update Order Status (Admin)
router.put("/update-status/:order_id", updateOrderStatus); 

// GET APIs for Orders
router.get("/all-orders", getAllOrders); // Get all orders (Admin)
router.get("/user/:user_id", getOrdersByUserId); // Get all orders of a specific user
router.get("/:order_id", getOrderByOrderId); // Get a specific order


// User Cancels Order by OrderID
router.put("/cancel/:user_id/:order_id", userCancelOrderById)

module.exports = router;
