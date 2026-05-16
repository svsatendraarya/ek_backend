// controllers/postOrder/exchangeOrder-Controller.js:-

const mongoose = require("mongoose");
// core models
const ExchangeOrder = require("../../models/postOrder/ExchangeOrder");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Notification = require("../../models/Notification");
const logAction = require("../../middlewares/auditLogger");
const BankDetails = require("../../models/postOrder/BankDetails");
const ReturnOrder = require("../../models/postOrder/ReturnOrder");
// services
const { 
    scheduleReversePickup 
} = require("../../services/postOrder/reversePickupService");
const { 
    computeOriginalNetPaidSum, 
    computeReplacementCartTotal 
} = require("../../services/postOrder/exchangePricingService");

const { 
    executeReplacement, 
    executeRefund 
} = require("../../services/postOrder/exchangeExecutionService");

const { uploadFile } = require("../../mediaHelper/upload");



// Create Exchange Order Request
const createExchangeRequest = async (req, res) => {
    try {
        // Accept RAW JSON OR MULTIPART with a single 'data' JSON field
        let payload = req.body;

        // If multipart: expect one field 'data' containing full JSON
        if (typeof req.body.data === "string") {
            try {
                const parsed = JSON.parse(req.body.data);
                payload = parsed;
            } catch (_e) {
                return res.status(400).json({ message: "Invalid JSON in 'data' field." });
            }
        }

        // =Basic scalars
        const original_order_id = typeof payload.original_order_id === "string" ? payload.original_order_id.trim() : payload.original_order_id;
        const user_id = typeof payload.user_id === "string" ? payload.user_id.trim() : payload.user_id;
        const reason = typeof payload.reason === "string" ? payload.reason.trim() : payload.reason;
        const description = typeof payload.description === "string" ? payload.description.trim() : payload.description;

        // Arrays (trust JSON; no bracketed parsing)
        const original_order_item_ids = Array.isArray(payload.original_order_item_ids) ? payload.original_order_item_ids : [];
        const replacement_order_items = Array.isArray(payload.replacement_order_items) ? payload.replacement_order_items : [];

        /* ---------- explicit duplicate validation for original_order_item_ids ---------- */
        const normalizedOriginalOrderItemIds = original_order_item_ids.map((value) => String(value));
        const uniqueOriginalOrderItemIds = Array.from(new Set(normalizedOriginalOrderItemIds));

        if (uniqueOriginalOrderItemIds.length !== normalizedOriginalOrderItemIds.length) {
            const duplicateValues = normalizedOriginalOrderItemIds.filter((value, index, arr) => arr.indexOf(value) !== index);
            return res.status(400).json({
                message: "original order items[] must not contain duplicate entries.",
                duplicates: Array.from(new Set(duplicateValues))
            });
        }

        // Files → upload; Body URLs (optional) → merge
        let images = [];
        if (req.files && req.files.length > 0) {
            for (const file of req.files) {
                const uploaded = await uploadFile(file, "exchanges", false);
                if (uploaded && !uploaded.error) {
                    images.push(uploaded);
                }
            }
        }
        if (Array.isArray(payload.images)) {
            const valid = payload.images.filter((u) => typeof u === "string" && u.trim().length > 0);
            images = images.concat(valid);
        }
        if (!Array.isArray(payload.images) && typeof payload.images === "string" && payload.images.trim().length > 0) {
            images.push(payload.images.trim());
        }

        // Required validations
        if (!original_order_id) {
            return res.status(400).json({ message: "original_order_id is required." });
        }
        if (!user_id) {
            return res.status(400).json({ message: "user_id is required." });
        }
        if (original_order_item_ids.length === 0) {
            return res.status(400).json({ message: "original_order_item_ids[] is required." });
        }
        if (replacement_order_items.length === 0) {
            return res.status(400).json({ message: "replacement_order_items[] is required." });
        }
        if (!reason) {
            return res.status(400).json({ message: "reason is required." });
        }

        // Order guards
        const order = await Order.findById(original_order_id);
        if (!order) {
            return res.status(404).json({ message: "Order not found." });
        }
        if (String(order.user_id) !== String(user_id)) {
            return res.status(403).json({ message: "Order does not belong to this user." });
        }
        if (order.order_status !== "Delivered") {
            return res.status(400).json({ message: "Exchange can be requested only for delivered orders." });
        }

        // Items exist + exchangeable
        const foundItems = await OrderItem.find({
            order_id: original_order_id,
            _id: { $in: original_order_item_ids }
        }).populate("product_id", "exchangeable");

        if (!foundItems || foundItems.length !== original_order_item_ids.length) {
            return res.status(400).json({ message: "One or more selected original order items are not found." });
        }

        // All products must be exchangeable
        const notExchangeable = foundItems.filter((it) => !it.product_id || it.product_id.exchangeable !== true);
        if (notExchangeable.length > 0) {
            return res.status(400).json({ message: "Selected items contain non-exchangeable products." });
        }

        //  Prevent overlaps
        const activeStatuses = [
            "Request Initiated",
            "Request Accepted",
            "Pickup Scheduled",
            "QC In Progress",
            "QC Passed",
            "Replacement Created",
            "Replacement Shipped"
        ];

        // Any existing exchange in active state for ANY of the selected items
        const overlapping = await ExchangeOrder.findOne({
            original_order_id,
            user_id,
            status: { $in: activeStatuses },
            original_order_item_ids: { $in: original_order_item_ids }
        }).lean();

        if (overlapping) {
            return res.status(409).json({ message: "An exchange is already in progress for one or more selected items." });
        }

        const activeReturnStatuses = [
            "Request Initiated",
            "Request Accepted",
            "Pickup Scheduled",
            "QC In Progress",
            "QC Passed",
            "Refund Initiated"
        ];

        const overlappingReturn = await ReturnOrder.findOne({
            order_id: original_order_id,
            user_id,
            status: { $in: activeReturnStatuses },
            order_item_ids: { $in: original_order_item_ids }
        }).lean();

        if (overlappingReturn) {
            return res.status(409).json({ message: "One or more selected items already have a return request in progress. Exchange cannot be created." });
        }

        // COD bank snapshot + upsert (simple)
        let bank_details_snapshot = null;

        if (order.payment_method === "COD") {
            const account_holder_name = typeof payload.account_holder_name === "string" ? payload.account_holder_name.trim() : payload.account_holder_name;
            const account_number = typeof payload.account_number === "string" ? payload.account_number.trim() : payload.account_number;
            const ifsc_code = typeof payload.ifsc_code === "string" ? payload.ifsc_code.trim() : payload.ifsc_code;
            const bank_name = typeof payload.bank_name === "string" ? payload.bank_name.trim() : payload.bank_name;
            const branch_name = typeof payload.branch_name === "string" ? payload.branch_name.trim() : payload.branch_name;
            const upi_id = typeof payload.upi_id === "string" ? payload.upi_id.trim() : payload.upi_id;

            const hasUpi = !!(upi_id && String(upi_id).trim());
            const hasAllBank =
                !!(account_holder_name && String(account_holder_name).trim()) &&
                !!(account_number && String(account_number).trim()) &&
                !!(ifsc_code && String(ifsc_code).trim()) &&
                !!(bank_name && String(bank_name).trim());

            if (!hasUpi && !hasAllBank) {
                return res.status(400).json({
                    message: "For COD exchanges, provide either upi_id OR all of account_holder_name, account_number, ifsc_code, bank_name."
                });
            }

            if (hasUpi) {
                bank_details_snapshot = { mode: "UPI", upi_id };
            }
            if (!hasUpi && hasAllBank) {
                bank_details_snapshot = {
                    mode: "BANK",
                    account_holder_name,
                    account_number,
                    ifsc_code,
                    bank_name,
                    branch_name: branch_name || null
                };
            }

            const updatePayload = {};
            if (hasUpi) {
                updatePayload.upi_id = upi_id;
            }
            if (hasAllBank) {
                updatePayload.account_holder_name = account_holder_name;
                updatePayload.account_number = account_number;
                updatePayload.ifsc_code = ifsc_code;
                updatePayload.bank_name = bank_name;
                if (branch_name) {
                    updatePayload.branch_name = branch_name;
                }
            }

            await BankDetails.findOneAndUpdate(
                { user_id },
                { $set: updatePayload, $setOnInsert: { user_id } },
                { upsert: true, new: true, runValidators: true }
            );
        }

        // Replacement items valid
        const exchangeRequest = await ExchangeOrder.create({
            original_order_id,
            user_id,
            original_order_item_ids,
            replacement_order_items,
            reason,
            description: description || null,
            images,
            status: "Request Initiated",
            bank_details_snapshot: bank_details_snapshot || null
        });

        await logAction({
            action_type: "EXCHANGE_REQUEST_CREATED",
            user_id,
            metadata: { exchange_request_id: exchangeRequest._id }
        });

        // Notify user (admin)
        await Notification.create({
            userId: user_id,
            type: "System",
            message: `Exchange request created for order #${order.order_number}.`,
            targetUrl: `/exchanges/${exchangeRequest._id}`,
            priority: "Low",
        });

        if (req.io && typeof req.io.to === "function") {
            req.io.to(String(user_id)).emit("notification", {
                type: "System",
                message: `Exchange request submitted for order #${order.order_number}.`
            });
        }

        return res.status(201).json({
            message: "Exchange request created successfully.",
            exchange_request: exchangeRequest
        });

    } catch (error) {
        return res.status(500).json({
            message: "Internal server error.",
            error: error.message
        });
    }
};




// Admin: Review Exchange Order Request
const reviewExchangeRequest = async (req, res) => {
    try {
        const { exchange_id } = req.params;
        const { approve, admin_remark } = req.body;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) {
            return res.status(404).json({ message: "Exchange request not found." });
        }

        // Only pending requests can be reviewed
        if (approve === false) {
            if (!admin_remark || !admin_remark.trim()) {
                return res.status(400).json({ message: "admin_remark is required when rejecting." });
            }

            exchangeRequest.status = "Request Rejected";
            exchangeRequest.admin_remark = admin_remark;
            await exchangeRequest.save();

            return res.status(200).json({
                message: "Exchange request rejected.",
                data: exchangeRequest
            });
        }

        // Approve flow → schedule pickup
        exchangeRequest.status = "Request Accepted";
        exchangeRequest.admin_remark = admin_remark || null;
        await exchangeRequest.save();

        const pickup = await scheduleReversePickup({ returnRequest: exchangeRequest });
        exchangeRequest.pickup_tracking_id = pickup.pickup_tracking_id;
        exchangeRequest.pickup_scheduled_at = pickup.pickup_scheduled_at;
        exchangeRequest.status = "Pickup Scheduled";
        await exchangeRequest.save();

        return res.status(200).json({
            message: "Exchange request approved and pickup scheduled.",
            data: exchangeRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Admin: Mark Warehouse Received
const markExchangeWarehouseReceived = async (req, res) => {
    try {
        const { exchange_id } = req.params;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) {
            return res.status(404).json({ message: "Exchange request not found." });
        }

        exchangeRequest.status = "QC In Progress";
        exchangeRequest.warehouse_received_at = new Date();
        await exchangeRequest.save();

        return res.status(200).json({
            message: "Exchange request received at warehouse. QC In Progress.",
            data: exchangeRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Admin: Set QC Result
const setExchangeQCResult = async (req, res) => {
    try {
        // Read inputs from request
        const { exchange_id } = req.params;
        const { result, qc_remark } = req.body;

        // Validate input
        if (!["Passed", "Failed"].includes(result)) {
            return res.status(400).json({ message: "result must be 'Passed' or 'Failed'." });
        }

        // Fetch exchange document
        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) {
            return res.status(404).json({ message: "Exchange request not found." });
        }

        // Save QC metadata on document
        exchangeRequest.qc_result = result;
        exchangeRequest.qc_remark = qc_remark || null;

        // QC Failed → short-circuit
        if (result === "Failed") {
            exchangeRequest.status = "QC Failed";
            await exchangeRequest.save();

            return res.status(200).json({
                message: "Exchange QC failed.",
                data: exchangeRequest
            });
        }

        // QC Passed → compute pricing + difference
        // Step 1: Compute original items net-paid after discount allocation
        const originalBreakup = await computeOriginalNetPaidSum({
            order_id: exchangeRequest.original_order_id,
            selected_item_ids: exchangeRequest.original_order_item_ids
        });

        // Step 2: Compute replacement cart total and price snapshot
        const replacementCart = await computeReplacementCartTotal({
            replacement_order_items: exchangeRequest.replacement_order_items
        });

        // Step 3: Extract totals (normalize to numbers)
        const originalNetPaidTotal = Number(originalBreakup.total || 0);
        const replacementItemsTotal = Number(replacementCart.total || 0);

        // Step 4: Compute difference (positive → user pays; negative → refund user)
        const differenceAmount = replacementItemsTotal - originalNetPaidTotal;

        // Step 5: Persist pricing snapshot + totals on exchange request
        exchangeRequest.replacement_pricing_snapshot = replacementCart.snapshot;
        exchangeRequest.original_items_net_paid_total = originalNetPaidTotal;
        exchangeRequest.replacement_items_total = replacementItemsTotal;
        exchangeRequest.difference_amount = differenceAmount;

        // Step 6: Set status to QC Passed and save
        exchangeRequest.status = "QC Passed";
        await exchangeRequest.save();

        return res.status(200).json({
            message: "Exchange QC passed. Awaiting difference settlement.",
            data: exchangeRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Confirmation (records intent only)
const confirmExchangeNextStep = async (req, res) => {
    try {
        const { exchange_id } = req.params;
        const { confirm_equal, confirm_refund, settlement_notes } = req.body;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) return res.status(404).json({ message: "Exchange request not found." });
        if (exchangeRequest.status !== "QC Passed") {
            return res.status(400).json({ message: "Next step can be confirmed only after QC Passed." });
        }

        // const isEqual = Number(exchangeRequest.difference_amount) === 0;

        if (confirm_equal === true && confirm_refund === true) {
            return res.status(400).json({ message: "Provide only one of confirm_equal or confirm_refund." });
        }
        if (confirm_equal !== true && confirm_refund !== true) {
            return res.status(400).json({ message: "Missing confirmation flag." });
        }
        // if (confirm_equal === true && !isEqual) {
        //     return res.status(400).json({ message: "Price is not equal. Cannot confirm replacement." });
        // }

        if (settlement_notes && String(settlement_notes).trim().length > 0) {
            exchangeRequest.admin_remark = settlement_notes;
        }

        if (confirm_equal === true) {
            exchangeRequest.confirmed_next_step = "REPLACEMENT";
            exchangeRequest.status = "Replacement Pending";
            await exchangeRequest.save();
            return res.status(200).json({ message: "Next step confirmed: replacement.", data: exchangeRequest });
        }

        exchangeRequest.confirmed_next_step = "REFUND";
        exchangeRequest.status = "Refund Pending";
        await exchangeRequest.save();
        return res.status(200).json({ message: "Next step confirmed: refund.", data: exchangeRequest });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Admin: Settle difference + optionally attach replacement order / external ref + handle refund-if-needed
const executeConfirmedExchangeAction = async (req, res) => {
    try {
        const { exchange_id } = req.params;
        const { replacement_order_id, external_replacement_reference, difference_settled, settlement_notes } = req.body;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) return res.status(404).json({ message: "Exchange request not found." });

        const nextStep = exchangeRequest.confirmed_next_step;
        if (!nextStep) return res.status(400).json({ message: "Confirm next step first using /confirm-next-step." });

        if (nextStep === "REPLACEMENT") {
            const result = await executeReplacement({
                exchangeRequest,
                replacement_order_id,
                external_replacement_reference,
                difference_settled,
                settlement_notes
            });
            if (result.error) return res.status(400).json({ message: result.error });
            return res.status(200).json({ message: "Replacement order created.", data: result.exchangeRequest });
        }

        if (nextStep === "REFUND") {
            const result = await executeRefund({
                req,
                exchangeRequest,
                difference_settled,
                settlement_notes
            });
            if (result.error) return res.status(400).json({ message: result.error });

            const closed = result.exchangeRequest.status === "Exchange Closed";
            if (closed) return res.status(200).json({ message: "Refund processed. Exchange closed.", data: result.exchangeRequest });
            return res.status(200).json({ message: "Refund initiated. Waiting for completion.", data: result.exchangeRequest });
        }
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Admin: Mark COD/Manual refund completed on Exchange
const markExchangeCodRefundCompleted = async (req, res) => {
    try {
        const { exchange_id } = req.params;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id);
        if (!exchangeRequest) {
            return res.status(404).json({ message: "Exchange request not found." });
        }

        const records = Array.isArray(exchangeRequest.refund_gateway_records)
            ? exchangeRequest.refund_gateway_records
            : [];

        let targetIndex = -1;
        for (let i = records.length - 1; i >= 0; i--) {
            const record = records[i];
            const isManual = record && record.gateway === "Other";
            const isCompleted = record && String(record.status || "").toUpperCase() === "COMPLETED";
            if (isManual && !isCompleted) {
                targetIndex = i;
                break;
            }
        }

        if (targetIndex < 0) {
            return res.status(400).json({ message: "No pending manual refund record found." });
        }

        exchangeRequest.refund_gateway_records[targetIndex].status = "COMPLETED";
        exchangeRequest.status = "Exchange Closed";
        await exchangeRequest.save();

        return res.status(200).json({
            message: "COD/manual refund marked as completed.",
            data: {
                exchange_request: exchangeRequest,
                refund_record: exchangeRequest.refund_gateway_records[targetIndex]
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};





// Get Exchange Request Order by ID
const getExchangeById = async (req, res) => {
    try {
        const { exchange_id } = req.params;

        const exchangeRequest = await ExchangeOrder.findById(exchange_id)
            .populate("replacement_order_id", "order_number")
            .populate("original_order_id", "order_number payment_method payment_status user_id payment_gateway")
            .populate({
                path: "original_order_item_ids",
                select: "_id product_id variant_id quantity price total_item_price tax_name percent_of_tax hsn_code",
                populate: {
                    path: "product_id",
                    select: "product_name product_variants",
                    populate: {
                        path: "product_variants.attribute_id",
                        select: "attribute_name attribute_value"
                    }
                }
            })
            .populate({
                path: "replacement_order_items.product_id",
                select: "product_name product_variants",
                populate: {
                    path: "product_variants.attribute_id",
                    select: "attribute_name attribute_value"
                }
            })
            .lean();

        if (!exchangeRequest) {
            return res.status(404).json({ message: "Exchange request not found." });
        }

        // ---------- helper utilities (kept inside for locality) ----------
        const getFirstNonEmptyValue = (...values) => {
            for (const value of values) {
                if (value) return value;
            }
            return null;
        };

        const getVariantDocumentFromProduct = (productDocument, variantId) => {
            const productVariants = Array.isArray(productDocument?.product_variants)
                ? productDocument.product_variants
                : [];
            if (!variantId) return null;
            return productVariants.find(
                (variantDocument) => String(variantDocument._id) === String(variantId)
            ) || null;
        };

        const getVariantImageUrl = (variantDocument) => {
            return getFirstNonEmptyValue(
                variantDocument?.image,
                Array.isArray(variantDocument?.gallery_image) && variantDocument.gallery_image[0],
                variantDocument?.variant_image,
                Array.isArray(variantDocument?.images) && variantDocument.images[0]
            );
        };

        const buildVariantAttributesList = (variantDocument, allowedNamesSet = null) => {
            const attributeRows = Array.isArray(variantDocument?.attribute_id)
                ? variantDocument.attribute_id
                : [];

            const shapedAttributes = attributeRows
                .map((attributeRow) => ({
                    _id: attributeRow?._id,
                    attribute_name: attributeRow?.attribute_name,
                    attribute_value: attributeRow?.attribute_value
                }))
                .filter((attribute) => attribute.attribute_name || attribute.attribute_value);

            if (!allowedNamesSet) {
                return shapedAttributes;
            }

            return shapedAttributes.filter((attribute) =>
                allowedNamesSet.has(String(attribute.attribute_name || "").toLowerCase())
            );
        };

        const shapeMinimalProductForResponse = (productDocument) => {
            if (!productDocument || typeof productDocument !== "object") return null;
            return {
                _id: productDocument._id,
                product_name: productDocument.product_name
            };
        };

        // ---------- ORIGINAL items shaping (retain all attributes) ----------
        exchangeRequest.original_order_item_ids = (exchangeRequest.original_order_item_ids || []).map((orderItemDocument) => {
            const shapedOrderItem = { ...orderItemDocument };

            const productDocument =
                shapedOrderItem.product_id && typeof shapedOrderItem.product_id === "object"
                    ? shapedOrderItem.product_id
                    : null;

            if (productDocument) {
                shapedOrderItem.product_id = shapeMinimalProductForResponse(productDocument);

                const matchedVariantDocument = getVariantDocumentFromProduct(
                    productDocument,
                    shapedOrderItem.variant_id
                );

                const variantImageUrl = getVariantImageUrl(matchedVariantDocument);
                const variantAttributes = buildVariantAttributesList(matchedVariantDocument);

                if (shapedOrderItem.variant_id) {
                    shapedOrderItem.variant_id = {
                        _id: matchedVariantDocument ? matchedVariantDocument._id : shapedOrderItem.variant_id,
                        image: variantImageUrl,
                        attributes: variantAttributes
                    };
                }
            }

            return shapedOrderItem;
        });

        // ---------- REPLACEMENT items shaping (only Color and Size + image) ----------
        const allowedAttributeNames = new Set(["color", "size"]);

        exchangeRequest.replacement_order_items = (exchangeRequest.replacement_order_items || []).map((replacementLineDocument) => {
            const shapedReplacementLine = { ...replacementLineDocument };

            const productDocument =
                shapedReplacementLine.product_id && typeof shapedReplacementLine.product_id === "object"
                    ? shapedReplacementLine.product_id
                    : null;

            if (productDocument) {
                shapedReplacementLine.product_id = shapeMinimalProductForResponse(productDocument);

                const matchedVariantDocument = getVariantDocumentFromProduct(
                    productDocument,
                    shapedReplacementLine.variant_id
                );

                const variantImageUrl = getVariantImageUrl(matchedVariantDocument);
                const variantAttributes = buildVariantAttributesList(
                    matchedVariantDocument,
                    allowedAttributeNames
                );

                if (shapedReplacementLine.variant_id) {
                    shapedReplacementLine.variant_id = {
                        _id: matchedVariantDocument ? matchedVariantDocument._id : shapedReplacementLine.variant_id,
                        image: variantImageUrl,
                        attributes: variantAttributes
                    };
                }
            }

            return shapedReplacementLine;
        });

        return res.status(200).json({
            message: "Exchange request fetched.",
            data: exchangeRequest
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Exchanges Request orders by User ID
const getExchangesByUser = async (req, res) => {
    try {
        const { user_id } = req.params;

        const exchanges = await ExchangeOrder.find({ user_id })
            .populate("replacement_order_id", "order_number")
            .populate("original_order_id", "order_number payment_method payment_status user_id payment_gateway")
            .populate({
                path: "original_order_item_ids",
                select: "_id product_id variant_id quantity price total_item_price tax_name percent_of_tax hsn_code",
                populate: { path: "product_id", select: "product_name product_variants" }
            })
            .sort({ createdAt: -1 })
            .lean();

        const shaped = (exchanges || []).map((doc) => {
            const shapedDoc = { ...doc };
            shapedDoc.original_order_item_ids = (shapedDoc.original_order_item_ids || []).map((orderItem) => {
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
            return shapedDoc;
        });

        return res.status(200).json({
            message: "Exchanges fetched.",
            data: shaped
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Get All Exchange Request Orders (Admin)
const getAllExchanges = async (req, res) => {
    try {
        const exchanges = await ExchangeOrder.find()
            .populate("replacement_order_id", "order_number")
            .populate("original_order_id", "order_number payment_method payment_status user_id payment_gateway")
            .populate({
                path: "original_order_item_ids",
                select: "_id product_id variant_id quantity price total_item_price tax_name percent_of_tax hsn_code",
                populate: { path: "product_id", select: "product_name product_variants" }
            })
            .sort({ createdAt: -1 })
            .lean();

        const shaped = (exchanges || []).map((doc) => {
            const shapedDoc = { ...doc };
            shapedDoc.original_order_item_ids = (shapedDoc.original_order_item_ids || []).map((orderItem) => {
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
            return shapedDoc;
        });

        return res.status(200).json({
            message: "All exchanges fetched.",
            data: shaped
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};



// Get Exchanges by Original Order ID
const getExchangesByOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(order_id)) {
            return res.status(400).json({ message: "Invalid order_id." });
        }

        const exchangeDocuments = await ExchangeOrder.find({ original_order_id: order_id })
            .populate("replacement_order_id", "order_number")
            .populate("original_order_id", "order_number payment_method payment_status user_id payment_gateway")
            .populate({
                path: "original_order_item_ids",
                select: "_id product_id variant_id quantity price total_item_price tax_name percent_of_tax hsn_code",
                populate: { path: "product_id", select: "product_name product_variants" }
            })
            .sort({ createdAt: -1 })
            .lean();

        const shapedExchangeDocuments = (exchangeDocuments || []).map((exchangeDocument) => {
            const shapedExchangeDocument = { ...exchangeDocument };

            shapedExchangeDocument.original_order_item_ids = (shapedExchangeDocument.original_order_item_ids || []).map((originalOrderItemDocument) => {
                const shapedOriginalOrderItem = { ...originalOrderItemDocument };

                const productDocument =
                    shapedOriginalOrderItem.product_id && typeof shapedOriginalOrderItem.product_id === "object"
                        ? shapedOriginalOrderItem.product_id
                        : null;

                if (productDocument) {
                    shapedOriginalOrderItem.product_id = {
                        _id: productDocument._id,
                        product_name: productDocument.product_name
                    };

                    const productVariants = Array.isArray(productDocument.product_variants)
                        ? productDocument.product_variants
                        : [];

                    const matchedVariantDocument = shapedOriginalOrderItem.variant_id
                        ? productVariants.find(
                            (variantDocument) => String(variantDocument._id) === String(shapedOriginalOrderItem.variant_id)
                          )
                        : null;

                    const variantImageUrl =
                        (matchedVariantDocument && (matchedVariantDocument.image || matchedVariantDocument.variant_image)) ||
                        (matchedVariantDocument && Array.isArray(matchedVariantDocument.images) ? matchedVariantDocument.images[0] : null) ||
                        null;

                    if (shapedOriginalOrderItem.variant_id) {
                        shapedOriginalOrderItem.variant_id = {
                            _id: matchedVariantDocument ? matchedVariantDocument._id : shapedOriginalOrderItem.variant_id,
                            image: variantImageUrl
                        };
                    }
                }

                return shapedOriginalOrderItem;
            });

            return shapedExchangeDocument;
        });

        return res.status(200).json({
            message: "Exchanges fetched by order_id.",
            data: shapedExchangeDocuments
        });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




module.exports = {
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
};
