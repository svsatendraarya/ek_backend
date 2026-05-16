// routes/postOrder/returnOrder-Routes.js

const express = require("express");
const router = express.Router();

const {
    createReturnRequest,
    reviewReturnRequest,
    markWarehouseReceived,
    setQCResult,
    markCodRefundCompleted,
    getReturnById,
    getReturnsByUser,
    getAllReturns,
    getReturnsByOrderId,
} = require("../../controllers/postOrder/returnOrder-Controller");

const { upload } = require("../../mediaHelper/upload");


// ******** Returns (Post-Order) **********

// Create a return request (User) — supports file upload (images/videos) via multipart/form-data
// NOTE: If the original order is COD → bank details are required in this request.

// Create Return Order (upsert BankDetails and store bank_details_id on the ReturnRequest).
router.post("/", upload, createReturnRequest);

// Admin: review a return request (approve / reject)
router.put("/review/:return_request_id", reviewReturnRequest);

// Admin: mark warehouse received (QC starts)
router.put("/warehouse-received/:return_request_id", markWarehouseReceived);

// Admin: set QC result (Passed / Failed) and trigger refund where required
router.put("/qc-result/:return_request_id", setQCResult);

// Admin: mark COD refund completed
router.put("/cod-refund-completed/:return_request_id", markCodRefundCompleted);

// Get returns by user id  (place BEFORE :return_request_id to avoid route shadowing)
router.get("/user/:user_id", getReturnsByUser);

// Get returns by order id  (place BEFORE :return_request_id)
router.get("/order/:order_id", getReturnsByOrderId);

// Get a single return request by id
router.get("/:return_request_id", getReturnById);

// Admin: list all return requests
router.get("/", getAllReturns);

module.exports = router;
