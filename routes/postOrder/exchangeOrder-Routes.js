// routes/postOrder/exchangeOrder-Routes.js:-

const express = require("express");
const router = express.Router();

const {
    createExchangeRequest,
    reviewExchangeRequest,
    markExchangeWarehouseReceived,
    setExchangeQCResult,
    confirmExchangeNextStep,
    executeConfirmedExchangeAction,
    markExchangeCodRefundCompleted,
    getExchangeById,
    getExchangesByUser,
    getAllExchanges,
    getExchangesByOrderId,
} = require("../../controllers/postOrder/exchangeOrder-Controller");

const { upload } = require("../../mediaHelper/upload");


// ******** Exchanges (Post-Order) **********

// Create an exchange request (User)
router.post("/", upload, createExchangeRequest);

// Admin: review exchange request (approve / reject)
router.put("/review/:exchange_id", reviewExchangeRequest);

// Admin: mark warehouse received (QC starts)
router.put("/warehouse-received/:exchange_id", markExchangeWarehouseReceived);

// Admin: set QC result (Passed / Failed)
router.put("/qc-result/:exchange_id", setExchangeQCResult);

// confirmation of Replacement Order / Refund next step
router.put("/confirm-next-step/:exchange_id", confirmExchangeNextStep);

// Admin: settle difference + link replacement order / external ref + handle refund-if-needed
router.put("/settle/:exchange_id", executeConfirmedExchangeAction);

// Admin: mark COD/manual refund completed on exchange
router.put("/cod-refund-completed/:exchange_id", markExchangeCodRefundCompleted);

// Get exchanges by user id
router.get("/user/:user_id", getExchangesByUser);

// Get a single exchange request by id
router.get("/:exchange_id", getExchangeById);

// get exchanges by order_id
router.get("/order/:order_id", getExchangesByOrderId);

// Admin: list all exchanges
router.get("/", getAllExchanges);


module.exports = router;

