const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createTicket,
    getAllTickets,
    getTicketById,
    getTicketsByUserId,
    getReturnRefundTicketByOrderId,
    getBatchReturnRefundTickets,
    updateTicketById,
    updateTicketConversation,
    deleteTicketById,
} = require("../controllers/customerSupport-Controller");

// Create support ticket
router.post("/", upload, createTicket);

// Get all tickets
router.get("/", getAllTickets);

// Get single ticket
router.get("/:id", getTicketById);

// Get tickets by user ID
router.get("/user/:user_id", getTicketsByUserId);

// Get Return/Refund ticket by Order ID
router.get("/order/:order_id/return-refund", getReturnRefundTicketByOrderId);

router.post("/return-refund/batch", getBatchReturnRefundTickets);

// Update ticket (with file upload support)
router.put("/:id", upload, updateTicketById);

// Add message to conversation
router.post("/conversation/:id", updateTicketConversation);

// Delete ticket
router.delete("/:id", deleteTicketById);

module.exports = router;
