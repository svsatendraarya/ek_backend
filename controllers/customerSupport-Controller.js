const CustomerSupport = require("../models/CustomerSupport");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");
const Order = require("../models/Order");


// Generate unique ticket number
const generateTicketNumber = () => {
    return `EK-${Date.now()}`;
};



// Create a new support ticket
const createTicket = async (req, res) => {
    try {
        const {
            user_id,
            subject,
            message,
            category,
            priority,
            order_id
        } = req.body;

        // Validate required fields
        if (!subject || !message) {
            return res.status(400).json({ message: "Subject and message are required" });
        }

        // Category = Return/Refund validations
        if (category === "Return/Refund") {

            // 1. Order ID must be provided
            if (!order_id) {
                return res.status(400).json({ message: "Order ID is required when category is Return/Refund." });
            }

            // 2. Validate Order exists and must be Delivered
            const linkedOrder = await Order.findById(order_id);

            if (!linkedOrder) {
                return res.status(404).json({ message: "Order not found for provided Order ID." });
            }

            if (linkedOrder.order_status !== "Delivered") {
                return res.status(400).json({
                    message: `Return/Refund can only be initiated when the order status is Delivered. Current status: ${linkedOrder.order_status}`
                });
            }
        }

        // Upload attachments to S3 (optional)
        let attachmentUrls = [];
        if (req.files && req.files.length > 0) {
            for (const file of req.files) {
                const uploaded = await uploadFile(file, "support", false);
                if (!uploaded.error) {
                    attachmentUrls.push(uploaded);
                }
            }
        }

        // Base conversation (always includes user's first message)
        const conversationArray = [
            {
                sender: "user",
                message: message
            }
        ];

        // If category is Return/Refund, auto-add admin message
        if (category === "Return/Refund") {
            conversationArray.push({
                sender: "admin",
                message: "We typically reply in 24 hours",
                createdAt: new Date()
            });
        }

        // Create new support ticket
        const newTicket = new CustomerSupport({
            user_id,
            order_id: order_id || null,
            ticket_number: generateTicketNumber(),
            subject,
            category,
            conversation: conversationArray,
            attachments: attachmentUrls,
            status: "Open",
            priority: priority || "Medium"
        });

        await newTicket.save();


        // ===== Update Order Status to Return Initiated if category is Return/Refund =====

        if (category === "Return/Refund") {
            const linkedOrder = await Order.findById(order_id);

            linkedOrder.order_status = "Return Initiated"; // Set order_status to Return Initiated
            await linkedOrder.save();
        }

        // ===============================================================================

        res.status(201).json({
            message: "Support ticket created successfully",
            data: newTicket,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Add new message to conversation array
const updateTicketConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const { sender, message } = req.body;

        if (!sender || !message) {
            return res.status(400).json({ message: "Sender and message are required" });
        }

        const ticket = await CustomerSupport.findById(id);

        if (!ticket) {
            return res.status(404).json({ message: "Ticket not found" });
        }

        // Add to conversation array
        ticket.conversation.push({
            sender,
            message
        });

        await ticket.save();

        res.status(200).json({
            message: "Conversation updated successfully",
            data: ticket
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get all support tickets (admin)
const getAllTickets = async (req, res) => {
    try {
        const tickets = await CustomerSupport.find().sort({ createdAt: -1 });

        res.status(200).json({
            message: "Support tickets fetched successfully",
            data: tickets,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get support ticket by ID
const getTicketById = async (req, res) => {
    try {
        const ticket = await CustomerSupport.findById(req.params.id);
        if (!ticket) {
            return res.status(404).json({ message: "Ticket not found" });
        }

        res.status(200).json({
            message: "Support ticket fetched successfully",
            data: ticket,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all tickets for a specific user
const getTicketsByUserId = async (req, res) => {
    try {
        const userId = req.params.user_id;

        const tickets = await CustomerSupport.find({ user_id: userId })
            .populate("user_id", "name email")
            .populate("order_id", "order_number")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "User-specific support tickets fetched successfully",
            data: tickets,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Return/Refund ticket by Order ID
const getReturnRefundTicketByOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        if (!order_id) {
            return res.status(400).json({ message: "Order ID is required" });
        }

        const ticket = await CustomerSupport.findOne({
            order_id: order_id,
            category: "Return/Refund"
        })
        .populate("user_id", "name email")
        .populate("order_id", "order_number");

        if (!ticket) {
            return res.status(404).json({ message: "No Return/Refund ticket found for this Order ID" });
        }

        res.status(200).json({
            message: "Return/Refund ticket fetched successfully",
            data: ticket
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update ticket fields (except conversation)
const updateTicketById = async (req, res) => {
    try {
        const { id } = req.params;

        // Fields allowed for update:
        const allowedFields = [
            "subject",
            "category",
            "priority",
            "status"
        ];

        // Extract only allowed fields from req.body
        let updateData = {};
        allowedFields.forEach(field => {
            if (req.body[field]) {
                updateData[field] = req.body[field];
            }
        });

        // Update the support ticket
        const updatedTicket = await CustomerSupport.findByIdAndUpdate(
            id,
            updateData,
            { new: true }
        );

        // If no ticket found, return 404
        if (!updatedTicket) {
            return res.status(404).json({ message: "Support ticket not found" });
        }

        // ================== START: Update linked Order Status ==================

        // If ticket status updated AND ticket has a linked order_id
        if (updateData.status && updatedTicket.order_id) {

            // Fetch the linked order using order_id
            const linkedOrder = await Order.findById(updatedTicket.order_id);

            if (linkedOrder) {
                // If ticket status changed to "In Progress" => update order_status to "Return Processing"
                if (updateData.status === "In Progress") {
                    linkedOrder.order_status = "Return Processing";
                }

                // If ticket status changed to "Resolved" => update order_status to "Return Approved"
                if (updateData.status === "Resolved") {
                    linkedOrder.order_status = "Return Approved";
                }

                // Save the updated order
                await linkedOrder.save();
            }
        }

        // ================== END: Update linked Order Status ==================


        // Send API response
        res.status(200).json({
            message: "Support ticket updated successfully",
            data: updatedTicket
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete ticket by ID (admin only)
const deleteTicketById = async (req, res) => {
    try {
        const ticket = await CustomerSupport.findById(req.params.id);
        if (!ticket) {
            return res.status(404).json({ message: "Ticket not found" });
        }

        // Delete attachments from S3 if any
        if (ticket.attachments.length > 0) {
            for (const url of ticket.attachments) {
                await deleteFile(url);
            }
        }

        await CustomerSupport.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Support ticket deleted successfully",
            data: ticket,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Batch fetch Return/Refund tickets for multiple orders
const getBatchReturnRefundTickets = async (req, res) => {
    try {
        const { order_ids } = req.body;

        if (!Array.isArray(order_ids) || order_ids.length === 0) {
            return res.status(400).json({ message: "order_ids must be a non-empty array" });
        }

        const tickets = await CustomerSupport.find({
            order_id: { $in: order_ids },
            category: "Return/Refund"
        })
            .select("order_id status conversation") // Only return needed fields
            .lean();

        const response = tickets.map(ticket => {
            const lastAdminMessage = ticket.conversation
                .filter(msg => msg.sender === "admin")
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

            return {
                order_id: ticket.order_id?.toString(),
                status: ticket.status,
                adminMessage: lastAdminMessage?.message || null
            };
        });

        res.status(200).json({
            message: "Batch Return/Refund tickets fetched successfully",
            tickets: response
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export all controller functions
module.exports = {
    createTicket,
    getAllTickets,
    getTicketById,
    getTicketsByUserId,
    getReturnRefundTicketByOrderId,
    getBatchReturnRefundTickets,
    updateTicketById,
    updateTicketConversation,
    deleteTicketById,
};
