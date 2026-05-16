// controllers/postOrder/returnOrder-Controller.js:-

const ReturnOrder = require("../../models/postOrder/ReturnOrder");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Product = require("../../models/Product");
const Notification = require("../../models/Notification");
const logAction = require("../../middlewares/auditLogger");
const {
    scheduleReversePickup,
} = require("../../services/postOrder/reversePickupService");
const { processQCForReturn } = require("../../services/postOrder/qcService");
const { uploadFile } = require("../../mediaHelper/upload");
const BankDetails = require("../../models/postOrder/BankDetails");


// Create Return Request
const createReturnRequest = async (req, res) => {
    try {
        const {
            order_id,
            user_id,
            order_item_ids,
            reason,
            description

            // IMPORTANT:
            // If order is COD, the request must also include:
            // account_holder_name, account_number, ifsc_code, bank_name (branch_name, upi_id optional)
        } = req.body;

        // Validate required Fields
        if (!order_id || !user_id || !order_item_ids || !Array.isArray(order_item_ids) || order_item_ids.length === 0 || !reason) {
            return res.status(400).json({ message: "order_id, user_id, order_item_ids[], reason are required." });
        }

        // Find the order
        const order = await Order.findById(order_id);
        if (!order) {
            return res.status(404).json({ message: "Order not found." });
        }

        // Ensure order belongs to this user
        if (String(order.user_id) !== String(user_id)) {
            return res.status(403).json({ message: "Order does not belong to this user." });
        }

        // Ensure only delivered orders can be returned
        if (order.order_status !== "Delivered") {
            return res.status(400).json({ message: "Return can be created only for delivered orders." });
        }

        // Find selected items
        const foundItems = await OrderItem.find({
            order_id,
            _id: { $in: order_item_ids }
        }).populate("product_id", "product_name returnable");

        // Ensure all requested items exist
        if (foundItems.length !== order_item_ids.length) {
            return res.status(400).json({ message: "One or more order items not found." });
        }

        // Ensure each item is returnable at product level
        const notReturnableItems = foundItems.filter((orderItem) => {
            if (!orderItem.product_id) {
                return true;
            }
            if (orderItem.product_id.returnable !== true) {
                return true;
            }
            return false;
        });

        if (notReturnableItems.length > 0) {
            return res.status(400).json({ message: "Selected items contain non-returnable products." });
        }

        // ------------ If COD, capture and upsert Bank Details and Keep id + immutable snapshot -----------
        let bankDetailsId = null;
        let bankDetailsSnapshot = null;

        if (order.payment_method === "COD") {
            const {
                account_holder_name,
                account_number,
                ifsc_code,
                bank_name,
                branch_name,
                upi_id
            } = req.body;

            const hasUpi = !!(upi_id && String(upi_id).trim());
            const hasAllBank =
                !!(account_holder_name && String(account_holder_name).trim()) &&
                !!(account_number && String(account_number).trim()) &&
                !!(ifsc_code && String(ifsc_code).trim()) &&
                !!(bank_name && String(bank_name).trim());

            // Enforce: either UPI OR all bank fields
            if (!hasUpi && !hasAllBank) {
                return res.status(400).json({
                    message: "For COD returns, provide either upi_id OR all of account_holder_name, account_number, ifsc_code, bank_name."
                });
            }

            const updatePayload = {};

            if (hasAllBank) {
                updatePayload.account_holder_name = account_holder_name;
                updatePayload.account_number = account_number;
                updatePayload.ifsc_code = ifsc_code;
                updatePayload.bank_name = bank_name;
            }

            if (branch_name) {
                updatePayload.branch_name = branch_name;
            }

            if (hasUpi) {
                updatePayload.upi_id = upi_id;
            }

            // Normalize selected path
            if (hasUpi && !hasAllBank) {
                updatePayload.account_holder_name = undefined;
                updatePayload.account_number = undefined;
                updatePayload.ifsc_code = undefined;
                updatePayload.bank_name = undefined;
            }

            // If Bank-only, unset UPI
            if (!hasUpi && hasAllBank) {
                updatePayload.upi_id = undefined;
            }

            // Upsert user's master bank details
            const upserted = await BankDetails.findOneAndUpdate(
                { user_id },
                { $set: updatePayload, $setOnInsert: { user_id } },
                { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
            );

            bankDetailsId = upserted._id;

            // Build immutable snapshot (default preference BANK; UPI only if explicitly provided)
            if (hasUpi) {
                bankDetailsSnapshot = {
                    mode: "UPI",
                    upi_id
                };
            }

            if (!hasUpi && hasAllBank) {
                bankDetailsSnapshot = {
                    mode: "BANK",
                    account_holder_name,
                    account_number,
                    ifsc_code,
                    bank_name,
                    branch_name: branch_name || null
                };
            }
        }

        // --------- Upload attachments to S3. (images or videos) -------
        let attachmentUrls = [];

        // A) Upload files from multipart (if present)
        if (req.files && req.files.length > 0) {
            for (const file of req.files) {
                // "returns" module name prefix; allow images/videos
                const uploaded = await uploadFile(file, "returns", false);
                if (!uploaded.error) {
                    attachmentUrls.push(uploaded);
                }
            }
        }

        // B) Merge any incoming URLs (if caller sent JSON with an array named "images")
        //    Accept either a JSON array or a stringified JSON array when using multipart.
        if (req.body.images) {
            try {
                const maybeArray = typeof req.body.images === "string"
                    ? JSON.parse(req.body.images)
                    : req.body.images;

            if (Array.isArray(maybeArray)) {
                const sanitized = maybeArray.filter((u) => typeof u === "string" && u.trim().length > 0);
                attachmentUrls = attachmentUrls.concat(sanitized);
            }
            } catch (parseError) {
                // ignore invalid images payload
            }
        }

        // Prepare payload
        const createPayload = {
            order_id,
            user_id,
            order_item_ids,
            reason,
            description: description || null,
            images: attachmentUrls,
            status: "Request Initiated",
            bank_details_id: bankDetailsId || null,
            bank_details_snapshot: bankDetailsSnapshot || null
        };

        // Create return request
        const returnRequest = await ReturnOrder.create(createPayload);

        // Log creation
        await logAction({
            action_type: "RETURN_REQUEST_CREATED",
            user_id,
            metadata: {
                order_id,
                return_request_id: returnRequest._id,
                is_cod: order.payment_method === "COD",
                bank_details_id: returnRequest.bank_details_id
            }
        });

        // Notify user
        await Notification.create({
            userId: user_id,
            type: "System",
            message: `Return requested for order #${order.order_number}.`,
            targetUrl: `/orders/${order._id}`,
            priority: "Low",
        });

        // Push socket event
        req.io.to(String(user_id)).emit("notification", {
            type: "System",
            message: `Return request submitted for order #${order.order_number}.`
        });

        return res.status(201).json({
            message: "Return request created.",
            data: returnRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Admin: Review Return Request (approve / Reject)
const reviewReturnRequest = async (req, res) => {
    try {
        const { return_request_id } = req.params;
        const { approve, admin_remark } = req.body;

        // Find return request
        const returnRequest = await ReturnOrder.findById(return_request_id);
        if (!returnRequest) {
            return res.status(404).json({ message: "Return request not found." });
        }

        // Validate approve flag
        if (typeof approve !== "boolean") {
            return res.status(400).json({ message: "approve must be boolean." });
        }

        // Reject flow
        if (approve === false) {
            if (!admin_remark || !admin_remark.trim()) {
                return res.status(400).json({ 
                    message: "admin_remark is required when rejecting." 
                });
            }
            
            returnRequest.status = "Request Rejected";
            returnRequest.admin_remark = admin_remark || null;
            await returnRequest.save();

            // Log
            await logAction({
                action_type: "RETURN_ORDER_REQUEST_REJECTED",
                metadata: {
                    return_request_id: returnRequest._id,
                    admin_remark: returnRequest.admin_remark
                }
            });

            // Notify User
            await Notification.create({
                userId: returnRequest.user_id,
                type: "System",
                message: "Your return request has been rejected.",
                targetUrl: `/returns/${returnRequest._id}`,
                priority: "Medium",
            });

            // push socket event
            req.io.to(String(returnRequest.user_id)).emit("notification", {
                type: "System",
                message: "Return request rejected."
            });

            return res.status(200).json({
                message: "Return request rejected.",
                data: returnRequest
            });
        }

        // Approve flow -> schedule reverse pickup
        returnRequest.status = "Request Accepted";
        returnRequest.admin_remark = admin_remark || null;
        await returnRequest.save();

        const pickupInfo = await scheduleReversePickup({ returnRequest });
        returnRequest.pickup_tracking_id = pickupInfo.pickup_tracking_id;
        returnRequest.pickup_scheduled_at = pickupInfo.pickup_scheduled_at;
        returnRequest.status = "Pickup Scheduled";
        await returnRequest.save();

        await logAction({
            action_type: "RETURN_REQUEST_APPROVED",
            metadata: {
                return_request_id: returnRequest._id,
                pickup_tracking_id: returnRequest.pickup_tracking_id
            }
        });

        await Notification.create({
            userId: returnRequest.user_id,
            type: "System",
            message: "Your return request is approved. Pickup scheduled.",
            targetUrl: `/returns/${returnRequest._id}`,
            priority: "High",
        });

        req.io.to(String(returnRequest.user_id)).emit("notification", {
            type: "System",
            message: "Return approved. Pickup scheduled."
        });

        return res.status(200).json({
            message: "Return request approved and pickup scheduled.",
            data: returnRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Admin: Mark Warehouse Received (QC start)
const markWarehouseReceived = async (req, res) => {
    try {
        const { return_request_id } = req.params;

        // Find return request
        const returnRequest = await ReturnOrder.findById(return_request_id);
        if (!returnRequest) {
            return res.status(404).json({ message: "Return request not found." });
        }

        // Update status to QC in progress
        returnRequest.status = "QC In Progress";
        returnRequest.warehouse_received_at = new Date();
        await returnRequest.save();

        await logAction({
            action_type: "RETURN_ORDER_WAREHOUSE_RECEIVED",
            metadata: {
                return_request_id: returnRequest._id
            }
        });

        return res.status(200).json({
            message: "Marked as warehouse received. QC In Progress.",
            data: returnRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Admin: Set QC Result (Passed / Failed) -> trigger refund using existing Order routes
const setQCResult = async (req, res) => {
    try {
        const { return_request_id } = req.params;
        const { result, qc_remark } = req.body;

        // Validate input
        if (!["Passed", "Failed"].includes(result)) {
            return res.status(400).json({ message: "result must be 'Passed' or 'Failed'." });
        }

        // Find return request
        const returnRequest = await ReturnOrder.findById(return_request_id);
        if (!returnRequest) {
            return res.status(404).json({ message: "Return request not found." });
        }

        // Save QC attributes
        returnRequest.qc_result = result;
        returnRequest.qc_remark = qc_remark || null;
        
        // Fail Flow 
        if (result === "Failed") {
            returnRequest.status = "QC Failed";
            await returnRequest.save();

            await logAction({
                action_type: "RETURN_ORDER_QC_FAILED",
                metadata: {
                    return_request_id: returnRequest._id,
                    qc_remark: returnRequest.qc_remark
                }
            });

            await Notification.create({
                userId: returnRequest.user_id,
                type: "System",
                message: "Return QC failed.",
                targetUrl: `/returns/${returnRequest._id}`,
                priority: "Medium",
            });

            req.io.to(String(returnRequest.user_id)).emit("notification", {
                type: "System",
                message: "Return QC failed."
            });

            return res.status(200).json({
                message: "QC marked as failed.",
                data: returnRequest
            });
        }

        // Passed flow → trigger refund (prepaid via gateway API, COD manual record)
        returnRequest.status = "QC Passed";
        await returnRequest.save();

        // Track if refund got completed instantly by the payment gateway
        let refundCompletedInstantly = false;

        const qcOutcome = await processQCForReturn({ req, returnRequest });

        returnRequest.status = "Refund Initiated";
        await returnRequest.save();

        // Auto-complete refund when gateway immediately confirms success
        const isPaymentGatewayFlow = qcOutcome && qcOutcome.type === "PG";
        if (isPaymentGatewayFlow === true) {
            // Razorpay success check (refund.status: processed/completed)
            const razorpayStatus =
                qcOutcome.refund_response &&
                qcOutcome.refund_response.refund &&
                qcOutcome.refund_response.refund.status;

            if (razorpayStatus === "processed" || razorpayStatus === "completed") {
                // Mark return as Refund Completed
                returnRequest.status = "Refund Completed";
                await returnRequest.save();
                refundCompletedInstantly = true;

                // Notify user for completed refund
                await Notification.create({
                    userId: returnRequest.user_id,
                    type: "Refund",
                    message: "Your refund has been completed.",
                    targetUrl: `/returns/${returnRequest._id}`,
                    priority: "High",
                });

                req.io.to(String(returnRequest.user_id)).emit("notification", {
                    type: "Refund",
                    message: "Refund completed.",
                });
            }

            // PhonePe success check (state: COMPLETED; sometimes nested under details)
            const phonepeState =
                (qcOutcome.refund_response && qcOutcome.refund_response.state) ||
                (qcOutcome.refund_response && qcOutcome.refund_response.details && qcOutcome.refund_response.details.state);

            if (phonepeState === "COMPLETED") {
                // Mark return as Refund Completed
                returnRequest.status = "Refund Completed";
                await returnRequest.save();
                refundCompletedInstantly = true;

                // Notify user for completed refund
                await Notification.create({
                    userId: returnRequest.user_id,
                    type: "Refund",
                    message: "Your refund has been completed.",
                    targetUrl: `/returns/${returnRequest._id}`,
                    priority: "High",
                });

                req.io.to(String(returnRequest.user_id)).emit("notification", {
                    type: "Refund",
                    message: "Refund completed.",
                });
            }
        }

        await logAction({
            action_type: "RETURN_QC_PASSED_REFUND_INITIATED",
            metadata: {
                return_request_id: returnRequest._id,
                type: qcOutcome.type
            }
        });

        // Send "Refund initiated" notification only when it wasn't instantly completed
        if (refundCompletedInstantly !== true) {
            await Notification.create({
                userId: returnRequest.user_id,
                type: "Refund",
                message: "Refund initiated for your return.",
                targetUrl: `/returns/${returnRequest._id}`,
                priority: "High",
            });

            req.io.to(String(returnRequest.user_id)).emit("notification", {
                type: "Refund",
                message: "Refund initiated for your return."
            });
        }

        return res.status(200).json({
            message: "QC Passed and refund initiated.",
            data: returnRequest,
            refund: qcOutcome
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Admin: Mark COD Refund Completed
const markCodRefundCompleted = async (req, res) => {
    try {
        // Pull id from path
        const { return_request_id } = req.params;

        // Fetch return request
        const returnRequest = await ReturnOrder.findById(return_request_id);
        if (!returnRequest) {
            return res.status(404).json({ message: "Return request not found." });
        }

        // Read existing gateway snapshots
        const gatewayRecords = Array.isArray(returnRequest.refund_gateway_records)
            ? returnRequest.refund_gateway_records
            : [];

        // Find most recent pending manual record (gateway = Other)
        let targetIndex = -1;
        for (let i = gatewayRecords.length - 1; i >= 0; i--) {
            const current = gatewayRecords[i];
            const gatewayName = current && current.gateway;
            const statusString = current && String(current.status || "");
            const isManual = gatewayName === "Other";
            const isAlreadyCompleted = statusString.toUpperCase() === "COMPLETED";
            if (isManual && !isAlreadyCompleted) {
                targetIndex = i;
                break;
            }
        }

        if (targetIndex < 0) {
            return res.status(400).json({ message: "No pending manual refund record found." });
        }

        // Update snapshot to completed and set return status
        returnRequest.refund_gateway_records[targetIndex].status = "COMPLETED";
        returnRequest.status = "Refund Completed";
        await returnRequest.save();

        // Audit
        await logAction({
            action_type: "COD_REFUND_COMPLETED",
            metadata: {
                return_request_id: returnRequest._id,
                refund_id: returnRequest.refund_gateway_records[targetIndex].refund_id
            }
        });

        // Notify user
        await Notification.create({
            userId: returnRequest.user_id,
            type: "Refund",
            message: "Your COD refund has been completed successfully.",
            targetUrl: `/returns/${returnRequest._id}`,
            priority: "High"
        });

        req.io.to(String(returnRequest.user_id)).emit("notification", {
            type: "Refund",
            message: "Your COD refund has been completed."
        });

        return res.status(200).json({
            message: "COD refund marked as completed.",
            data: {
                return_request: returnRequest,
                refund_record: returnRequest.refund_gateway_records[targetIndex]
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Return By Id
const getReturnById = async (req, res) => {
    try {
        const { return_request_id } = req.params;

        const returnRequest = await ReturnOrder.findById(return_request_id)
            .populate("order_id", "order_number payment_method payment_gateway payment_status user_id")
            .populate({ path: "order_item_ids", populate: { path: "product_id", select: "product_name product_variants" } })
            .lean();

        if (!returnRequest) {
            return res.status(404).json({ message: "Return request not found." });
        }

        returnRequest.order_item_ids = (returnRequest.order_item_ids || []).map((orderItem) => {
            const item = { ...orderItem };
            const productDoc = item.product_id && typeof item.product_id === "object" ? item.product_id : null;

            if (productDoc) {
                item.product_id = { _id: productDoc._id, product_name: productDoc.product_name };

                const variants = Array.isArray(productDoc.product_variants) ? productDoc.product_variants : [];
                const matchedVariant = item.variant_id
                    ? variants.find((variantDoc) => String(variantDoc._id) === String(item.variant_id))
                    : null;

                const imageUrl =
                    (matchedVariant && (matchedVariant.image || matchedVariant.variant_image)) ||
                    (matchedVariant && Array.isArray(matchedVariant.images) ? matchedVariant.images[0] : null) ||
                    null;

                if (item.variant_id) {
                    item.variant_id = {
                        _id: matchedVariant ? matchedVariant._id : item.variant_id,
                        image: imageUrl
                    };
                }
            }

            return item;
        });

        return res.status(200).json({ message: "Return fetched.", data: returnRequest });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Returns By User
const getReturnsByUser = async (req, res) => {
    try {
        const { user_id } = req.params;

        const list = await ReturnOrder.find({ user_id })
            .populate("order_id", "order_number payment_method payment_gateway payment_status user_id")
            .populate("order_item_ids")
            // .populate("bank_details_id", "-__v -createdAt -updatedAt")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            message: "Returns fetched.",
            data: list
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Admin: List All Returns
const getAllReturns = async (req, res) => {
    try {
        const list = await ReturnOrder.find()
            .populate("order_id", "order_number payment_method payment_gateway payment_status user_id")
            .populate("order_item_ids")
            // .populate("bank_details_id", "-__v -createdAt -updatedAt")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            message: "Returns fetched.",
            data: list
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Get Returns By Order ID (can return one or many if you allow multiple requests per order)
const getReturnsByOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        if (!order_id) {
            return res.status(400).json({ message: "order_id is required." });
        }

        const list = await ReturnOrder.find({ order_id })
            .populate("order_id", "order_number payment_method payment_gateway payment_status user_id")
            .populate("order_item_ids")
            // .populate("bank_details_id", "-__v -createdAt -updatedAt")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            message: "Returns fetched by order_id.",
            data: list,
        });
        
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};


module.exports = {
    createReturnRequest,
    reviewReturnRequest,
    markWarehouseReceived,
    setQCResult,
    markCodRefundCompleted,
    getReturnById,
    getReturnsByUser,
    getAllReturns,
    getReturnsByOrderId,
};
