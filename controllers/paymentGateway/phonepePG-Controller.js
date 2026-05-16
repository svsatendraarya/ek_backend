// controllers/paymentGateway/phonepePG-Controller.js

const { RefundRequest } = require("pg-sdk-node");
const { StandardCheckoutPayRequest } = require("pg-sdk-node");
const { phonepeClient } = require("../../middlewares/phonepeClient");
const Notification = require("../../models/Notification");
const logAction = require("../../middlewares/auditLogger");
const User = require("../../models/User");
const Cart = require("../../models/Cart");
const CartItem = require("../../models/CartItem");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const { sendOrderConfirmationEmail } = require("../../middlewares/sendEmail");


// Initiate PhonePe Payment
const initiatePhonePePayment = async (req, res) => {
    try {
        const { order_id } = req.body;

        const order = await Order.findById(order_id);
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        const merchantOrderId = `T-${order._id}-${Date.now()}`;
        order.phonepe_merchant_order_id = merchantOrderId;
        await order.save();

        const amount = Math.round(order.total_order_price * 100); // in paisa
        const redirectUrl = `https://estylishkart.com/phonepe-processing?merchantOrderId=${merchantOrderId}`;

        const request = StandardCheckoutPayRequest.builder()
            .merchantOrderId(merchantOrderId)
            .amount(amount)
            .redirectUrl(redirectUrl)
            .build();

        const response = await phonepeClient.pay(request);

        if (response.redirectUrl) {
            return res.status(200).json({
                message: "PhonePe URL generated successfully",
                redirect_url: response.redirectUrl,
                merchantOrderId,
            });
        } else {
            return res.status(500).json({
                message: "Failed to generate PhonePe redirect URL",
                details: response,
            });
        }
    } catch (error) {
        console.error("PhonePe initiation error:", error);
        return res.status(500).json({ message: error.message });
    }
};

// Handle PhonePe Callback (Payment Capture)
const phonePeCallback = async (req, res) => {
    try {
        const { merchantTransactionId } = req.body;

        if (!merchantTransactionId) {
            return res.status(400).json({ message: "Missing merchantTransactionId" });
        }

        // Use SDK to get payment status
        const response = await phonepeClient.getOrderStatus(merchantTransactionId);

        // console.log("PhonePe callback response:", response);

        const orderId = merchantTransactionId.split("T-")[1].split("-")[0];
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (response.state === "COMPLETED") {
            // Save PhonePe details
            order.payment_status = "Paid";
            order.order_status = "Pending";
            order.phonepe_payment_details = {
                orderId: response.orderId,
                paymentMode: response.paymentDetails?.[0]?.paymentMode || null,
                transactionId: response.paymentDetails?.[0]?.transactionId || null,
                state: response.paymentDetails?.[0]?.state || null,
                amount: response.paymentDetails?.[0]?.amount || null,
                // raw_response: response // store full response for debugging/audit if desired
            };
            
            await order.save();

            // ===== START: Create OrderItems, clear cart, update stock =====

            // 1. Fetch cart items
            const cartItems = await CartItem.find({ cart_id: order.cart_id }).populate("product_id");

            // 2. Recreate order items if not already created
            const existingOrderItems = await OrderItem.find({ order_id: order._id });

            if (existingOrderItems.length === 0) {
                for (const item of cartItems) {
                    if (!item.product_id) continue;

                    await OrderItem.create({
                        order_id: order._id,
                        product_id: item.product_id._id,
                        variant_id: item.variant_id || null,
                        quantity: item.quantity,
                        price: item.price,
                        total_item_price: item.total_item_price
                    });
                }
            }

            // 3. Remove CartItems and reset cart price
            await CartItem.deleteMany({ cart_id: order.cart_id });
            await Cart.findByIdAndUpdate(order.cart_id, { total_cart_price: 0 });

            // 4. Update product and variant stock
            const orderItems = await OrderItem.find({ order_id: order._id }).populate("product_id");
            for (const item of orderItems) {
                const product = item.product_id;
                if (!product) continue;

                if (product.product_type === "Simple Product") {
                    product.stock_availability = Math.max(0, product.stock_availability - item.quantity);
                    await product.save();
                }

                if (item.variant_id) {
                    const variantIndex = product.product_variants.findIndex(
                        v => v._id.toString() === item.variant_id.toString()
                    );
                    if (variantIndex !== -1) {
                        product.product_variants[variantIndex].variant_stock_availability = Math.max(
                            0,
                            product.product_variants[variantIndex].variant_stock_availability - item.quantity
                        );
                        await product.save();
                    }
                }
            }

            // ===== END: Create OrderItems, clear cart, update stock =====

        
            // Remove CartItems after successful payment
            // if (order.cart_id) {
            //     await CartItem.deleteMany({ cart_id: order.cart_id });
            //     await Cart.findByIdAndUpdate(order.cart_id, { total_cart_price: 0 });
            // }        

            await Notification.create({
                userId: order.user_id,
                type: "Payment",
                message: `Payment successful for Order #${order.order_number} via PhonePe.`,
                targetUrl: `/orders/${order._id}`,
                priority: "High",
            });

            req.io.to(order.user_id.toString()).emit("notification", {
                type: "Payment",
                message: `Order #${order.order_number} paid via PhonePe.`,
            });

            await logAction({
                action_type: "PAYMENT_SUCCESS",
                user_id: order.user_id,
                metadata: {
                    order_number: order.order_number,
                    payment_gateway: "PhonePe",
                    merchantTransactionId,
                },
            });

            // SEND ORDER CONFIRMATION EMAIL
            const user = await User.findById(order.user_id);
            const populatedOrder = await Order.findById(order._id)
                .populate("shipping_address")
                .populate("billing_address")
                .lean();
            const order_items = await OrderItem.find({ order_id: order._id })
                .populate("product_id")
                .lean();
            populatedOrder.order_items = order_items;

            await sendOrderConfirmationEmail(user.email, order.order_number, populatedOrder, user);
            // END OF SEND ORDER CONFIRMATION EMAIL

            return res.status(200).json({
                message: "Payment verified and order confirmed!",
                details: response,
            });

        } else {
            order.payment_status = "Failed";
            order.order_status = "Failed";
            await order.save();

            return res.status(400).json({
                message: "Payment failed, order cancelled.",
                details: response,
            });
            
        }

    } catch (error) {
        console.error("PhonePe callback error:", error);
        return res.status(500).json({ message: error.message });
    }
};



// Fetch All PhonePe Transactions
const fetchAllPhonePeTransactions = async (req, res) => {
    try {
        const transactions = await Order.find({
            payment_gateway: "PhonePe"
        })
        .select(
            "order_number user_id total_order_price payment_status order_status phonepe_order_id phonepe_payment_mode phonepe_transaction_id phonepe_payment_state createdAt"
        )
        .populate("user_id", "name email")
        .sort({ createdAt: -1 });

        res.status(200).json({
            message: "PhonePe transactions fetched successfully",
            data: transactions,
        });
    } catch (error) {
        console.error("Error fetching PhonePe transactions:", error);
        res.status(500).json({ message: "Failed to fetch PhonePe transactions", error: error.message });
    }
};



// Refund PhonePe Payment
const refundPhonePePayment = async (req, res) => {
    try {
        const { order_id, amount } = req.body;

        if (!order_id || !amount) {
            return res.status(400).json({ message: "Order ID and refund amount are required." });
        }

        const order = await Order.findById(order_id);
        if (!order) {
            return res.status(404).json({ message: "Order not found." });
        }

        if (order.payment_gateway !== "PhonePe" || order.payment_status !== "Paid") {
            return res.status(400).json({ message: "This order is not eligible for refund via PhonePe." });
        }

        if (!order.phonepe_merchant_order_id) {
            return res.status(400).json({ message: "No valid PhonePe merchant order ID found for refund." });
        }

        // Get original paid amount in paise (from callback saved data)
        const originalPaidPaise = order.phonepe_payment_details?.amount || 0;
        if (!originalPaidPaise) {
            return res.status(400).json({ message: "Original payment amount not found in order details." });
        }

        // Calculate already refunded amount in paise
        const alreadyRefundedPaise = order.refunds
          .filter((r) => r.status !== "FAILED") // ignore failed refunds
          .reduce((sum, r) => sum + Math.round(r.amount * 100), 0);

        //  Convert new refund request amount to paise
        const refundAmountPaise = Math.round(amount * 100);

        // Check if refund exceeds available balance
        const remainingRefundablePaise = originalPaidPaise - alreadyRefundedPaise;
        if (refundAmountPaise > remainingRefundablePaise) {
            return res.status(400).json({
                message: `Refund amount exceeds remaining refundable balance. Remaining refundable: ₹${(remainingRefundablePaise / 100).toFixed(2)}`
            });
        }

        const refundId = `R-${order._id}-${Date.now()}`;

        // console.log("Refund Request:", {
        //     originalMerchantOrderId: order.phonepe_merchant_order_id,
        //     refundAmount: refundAmountPaise,
        //     refundId,
        // });

        // Build refund request as per PhonePe docs
        const refundRequest = RefundRequest.builder()
            .amount(refundAmountPaise)
            .merchantRefundId(refundId)
            .originalMerchantOrderId(order.phonepe_merchant_order_id)
            .build();

        const response = await phonepeClient.refund(refundRequest);

        // console.log("PhonePe Refund Response:", response);

        // Fetch refunded items from request
        const refundedItems = await OrderItem.find({ 
            order_id: order._id, 
            _id: { $in: req.body.refunded_item_ids || [] } 
        }).populate("product_id", "product_name");

        // Save refund in DB
        order.refunds.push({
            refund_id: refundId,
            gateway: "PhonePe",
            items: refundedItems.map(item => ({
                order_item_id: item._id,
                product_name: item.product_id?.product_name || "Unknown Product",
                quantity: item.quantity,
                refund_amount: item.total_item_price
            })),
            amount, // in ₹
            currency: "INR",
            status: response.state || "PENDING",
            created_at: new Date()
        });
        await order.save();

        await Notification.create({
            userId: order.user_id,
            type: "Refund",
            message: `Refund of ₹${amount} initiated for Order #${order.order_number} via PhonePe.`,
            targetUrl: `/orders/${order._id}`,
            priority: "High",
        });

        req.io.to(order.user_id.toString()).emit("notification", {
            type: "Refund",
            message: `Refund of ₹${amount} initiated for Order #${order.order_number}.`,
        });

        await logAction({
            action_type: "REFUND_INITIATED",
            user_id: order.user_id,
            metadata: {
                order_number: order.order_number,
                refund_id: refundId,
                refund_amount: amount,
                payment_gateway: "PhonePe",
            },
        });

        return res.status(200).json({
            message: "Refund initiated successfully",
            refund_id: refundId,
            details: response,
        });
    } catch (error) {
        console.error("PhonePe refund error:", error);
        return res.status(500).json({ message: error.message });
    }
};




module.exports = {
    initiatePhonePePayment,
    phonePeCallback,
    fetchAllPhonePeTransactions,
    refundPhonePePayment,
};
