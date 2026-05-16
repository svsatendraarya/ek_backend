// controllers/order-Controller.js:-

const Product = require("../models/Product");
const ProductAttribute = require("../models/ProductAttribute");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Cart = require("../models/Cart");
const CartItem = require("../models/CartItem");
const ShippingAddress = require("../models/ShippingAddress");
const BillingAddress = require("../models/BillingAddress");
const User = require("../models/User");
const { generatePaymentPayload, encryptPayload } = require("../middlewares/iciciPayment");
const AppliedCoupons = require("../models/coupons/AppliedCoupons");
const Notification = require("../models/Notification");
const razorpayInstance = require("../middlewares/razorpay");
const { sendToShiprocket } = require("../middlewares/shiprocket");
const { 
    sendOrderConfirmationEmail,
    sendOrderRejectionEmail,
} = require("../middlewares/sendEmail");
const logAction = require("../middlewares/auditLogger");
const restoreStockForCancelledOrRejectedOrder = require("../middlewares/restoreStock");
const ShippingRate = require("../models/ShippingRate");


// Function to generate the next order number
const generateOrderNumber = async () => {
    const lastOrder = await Order.findOne().sort({ order_number: -1 }).select("order_number");

    // Ensure lastOrder exists and has a valid order_number
    if (!lastOrder || typeof lastOrder.order_number !== "number") {
        return 100000; // Start from 100000 if no previous order exists
    }

    return lastOrder.order_number + 1; // Increment last order number
};



// Initiate Product Checkout (Redirect to ICICI Payment Gateway)
const productCheckout = async (req, res) => {
    try {
        const {
            user_id,
            shipping_address_id,
            billing_address_id,
            payment_method,
            payment_gateway,
        } = req.body;

        // Fetch User Data
        const user = await User.findById(user_id);
        if (!user) {
            return res.status(404).json({ message: "User not found!" });
        }

        // Find the User's Cart
        const cart = await Cart.findOne({ user_id });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found!" });
        }

        if (!cart._id) {
            return res.status(400).json({
                message: "Cart ID is required for this type of checkout."
            });
        }

        // Fetch Cart Items
        const cartItems = await CartItem.find({ cart_id: cart._id }).populate("product_id");
        if (cartItems.length === 0) {
            return res.status(400).json({ message: "Cart is empty!" });
        }

        // Validate Shipping Address
        const shippingAddress = await ShippingAddress.findById(shipping_address_id);
        if (!shippingAddress) {
            return res.status(400).json({ message: "Invalid shipping address!" });
        }

        // Validate Billing Address (If Provided)
        if (billing_address_id) {
            const billingAddressExists = await BillingAddress.exists({ _id: billing_address_id });
            if (!billingAddressExists) {
                return res.status(400).json({ message: "Invalid billing address!" });
            }
        }

        // Validate payment gateway ONLY if payment method is Online
        if (payment_method === "Online Payment" && !["Razorpay", "PhonePe", "ICICI"].includes(payment_gateway)) {
            return res.status(400).json({ message: "Invalid or missing payment gateway." });
        }


        // Use total_cart_price from Cart (it already includes shipping charges)
        let total_order_price = cart.total_cart_price;

        // Fetch COD charge if payment method is COD
        let cod_charge = 0;
        if (payment_method === "COD") {
            const activeShippingRate = await ShippingRate.findOne({ status: "Active" }).sort({ createdAt: -1 });
            if (activeShippingRate && activeShippingRate.cod_charge) {
                cod_charge = activeShippingRate.cod_charge;
                total_order_price += cod_charge; // Add COD charge
            }
        }

        // Generate a Unique Order Number
        const order_number = await generateOrderNumber();

        // Create Order Entry
        const newOrder = await Order.create({
            order_number: order_number,
            user_id,
            cart_id: cart._id,
            total_order_price,
            shipping_charge: cart.shipping_charge || 0,
            cod_charge,
            shipping_address: shipping_address_id,
            billing_address: billing_address_id || null,
            payment_method,
            payment_status: "Pending",
            order_status: "Pending",
            payment_gateway,
        });

        // **Find applied coupon for this user**
        // const appliedCoupons = await AppliedCoupons.find({
        //     user_id,
        //     order_id: null
        // });

        // ========== Save Applied Coupons (if any) ==========
        // if (appliedCoupons.length > 0) {
        //     // **Extract the actual discount coupon IDs**
        //     const discountCouponIds = appliedCoupons.map(coupon => coupon.discount_coupon_id);

        //     // **Save discount coupon IDs in the Order model**
        //     newOrder.applied_coupon_id = discountCouponIds;
        //     await newOrder.save();

        //     // **Update applied coupons with order_id**
        //     await AppliedCoupons.updateMany(
        //         { user_id, order_id: null },
        //         { $set: { order_id: newOrder._id } }
        //     );
        // }

        // ========== Move applied_coupon_id from Cart to Order ==========

        if (cart.applied_coupon_id && cart.applied_coupon_id.length > 0) {
            newOrder.applied_coupon_id = [...cart.applied_coupon_id];
            await newOrder.save();

            // Update AppliedCoupons to attach order_id
            await AppliedCoupons.updateMany(
                { _id: { $in: cart.applied_coupon_id } },
                { $set: { order_id: newOrder._id } }
            );

            // Clear applied_coupon_id from Cart
            cart.applied_coupon_id = [];
            await cart.save();
        }
        // ========== End: Save Applied Coupons ==========


        for (const item of cartItems) {
            if (!item.product_id) continue;

            await OrderItem.create({
                order_id: newOrder._id,
                product_id: item.product_id._id,
                variant_id: item.variant_id || null,
                quantity: item.quantity,
                price: item.price,
                total_item_price: item.total_item_price,
                tax_name: item.tax_name || null,
                percent_of_tax: item.percent_of_tax || 0,
                hsn_code: item.product_id.hsn_code || null
            });

            // **Update Stock Only for COD Orders**
            if (payment_method === "COD") {
                // **Update Stock Availability for Simple Products**
                if (item.product_id && item.product_id.product_type === "Simple Product") {
                    const updatedStock = Math.max(0, item.product_id.stock_availability - item.quantity);

                    // Update product stock
                    await Product.findByIdAndUpdate(item.product_id._id, { stock_availability: updatedStock });

                    // **Emit Notifications for Stock Changes**
                    if (updatedStock === 0) {
                        req.io.emit("productOutOfStock", { message: `Stock up fast: ${item.product_id.product_name} is out of stock.` });
                    }
                    if (updatedStock < 10 && updatedStock >= 1) {
                        req.io.emit("productLowStock", { message: `${item.product_id.product_name} stock is less than 10.` });
                    }
                }

                // **Update Variant Stock Availability for Variable Products**
                if (item.variant_id && item.product_id) {
                    const product = await Product.findById(item.product_id._id);
                    if (product) {
                        const variantIndex = product.product_variants.findIndex(v => v._id.toString() === item.variant_id.toString());
                        if (variantIndex !== -1) {
                            const updatedStock = Math.max(0, product.product_variants[variantIndex].variant_stock_availability - item.quantity);
                            product.product_variants[variantIndex].variant_stock_availability = updatedStock;
                            await product.save();

                            // **Emit Notifications for Stock Changes**
                            if (updatedStock === 0) {
                                req.io.emit("productOutOfStock", { message: `Stock up fast: ${item.product_id.product_name} is out of stock.` });
                            }
                            if (updatedStock < 10 && updatedStock >= 1) {
                                req.io.emit("productLowStock", { message: `${item.product_id.product_name} stock is less than 10.` });
                            }
                        }
                    }
                }
            }
        }

        // Razorpay: Always trigger if payment_method === "Online Payment"
        if (payment_method === "Online Payment") {
            if (payment_gateway === "Razorpay") {
                const razorpayOrder = await razorpayInstance.orders.create({
                    amount: total_order_price * 100,
                    currency: "INR",
                    receipt: `order_rcptid_${newOrder._id}`,
                    payment_capture: 1,
                });
        
                newOrder.razorpay_order_id = razorpayOrder.id;
                await newOrder.save();

                // Emit Real-Time Notification for New Order
                req.io.emit("newOrder", { message: `New Order #${order_number}` });

                await Notification.create({
                    userId: newOrder.user_id,
                    type: "Order",
                    message: `Your order #${order_number} has been placed successfully.`,
                    targetUrl: `/orders/${newOrder._id}`,
                    priority: "High",
                });

                req.io.to(newOrder.user_id.toString()).emit("notification", {
                    type: "Order",
                    message: `Order #${order_number} placed successfully.`,
                });

                // Fetch populated order details
                const populatedOrder = await Order.findById(newOrder._id)
                    .populate("shipping_address")
                    .populate("billing_address")
                    .lean();

                const order_items = await OrderItem.find({ order_id: newOrder._id })
                    .populate("product_id")
                    .lean();

                populatedOrder.order_items = order_items;


                // Log the creation of a new order (Online Payment)
                await logAction({
                    action_type: "CREATE_ORDER",
                    user_id,
                    metadata: {
                        order_number,
                        payment_method,
                        total_order_price
                    }
                });
        
                return res.status(200).json({
                    message: "Order created. Proceed to Razorpay payment.",
                    order_id: razorpayOrder.id,
                    amount: razorpayOrder.amount,
                    currency: razorpayOrder.currency,
                    order: newOrder,
                });
            }
        
            if (payment_gateway === "PhonePe") {
                return res.status(200).json({
                    message: "Order created. Proceed to PhonePe payment.",
                    order: newOrder,
                });
            }

        
            if (payment_gateway === "ICICI") {
                const payload = generatePaymentPayload(newOrder);
                const encryptedData = encryptPayload(payload);
                return res.status(200).json({
                    message: "Redirect to ICICI gateway",
                    redirectForm: encryptedData,
                    order: newOrder,
                });
            }
        }

        // Remove All Items from Cart
        await CartItem.deleteMany({ cart_id: cart._id });

        // Reset Cart Total Price
        cart.total_cart_price = 0;
        await cart.save();

        // Emit Real-Time Notification for New Order
        req.io.emit("newOrder", { message: `New Order #${order_number}` });

        await Notification.create({
            userId: newOrder.user_id,
            type: "Order",
            message: `Your order #${order_number} has been placed successfully.`,
            targetUrl: `/orders/${newOrder._id}`,
            priority: "High",
        });
        req.io.to(newOrder.user_id.toString()).emit("notification", {
            type: "Order",
            message: `Order #${order_number} placed successfully.`,
        });

        const populatedOrder = await Order.findById(newOrder._id)
            .populate("shipping_address")
            .populate("billing_address")
            .lean();

        const order_items = await OrderItem.find({ order_id: newOrder._id })
            .populate("product_id")
            .lean();

        populatedOrder.order_items = order_items;

        await sendOrderConfirmationEmail(user.email, order_number, populatedOrder, user);


        // Log the creation of a new order (COD only)
        await logAction({
            action_type: "CREATE_ORDER",
            user_id,
            metadata: {
                order_number,
                payment_method,
                total_order_price
            }
        });          

        // **If Payment Method is COD, Return Success Response**
        if (payment_method === "COD") {
            return res.status(200).json({
                message: "Order placed successfully!",
                data: newOrder
            });
        }

        res.status(200).json({
            message: "Order Created Successfully!",
            data: newOrder,
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Update Order Status (Admin)
const updateOrderStatus = async (req, res) => {
    try {
        const { order_id } = req.params;
        const { order_status, admin_remark } = req.body;

        const order = await Order.findById(order_id);
        if (!order) {
            return res.status(404).json({
                message: "Order not found!"
            });
        }

        // Prevent manual update to Failed status
        if (order_status === "Failed") {
            return res.status(400).json({
                message: "Order cannot be marked as Failed manually. Failed status is only set when payment fails."
            });
        }

        // Assign order number if missing
        if (!order.order_number) {
            const lastOrder = await Order.findOne().sort({ order_number: -1 }).select("order_number");
            order.order_number = lastOrder ? lastOrder.order_number + 1 : 100000;
        }

        // Validate admin_remark based on status
        if (["Confirmed", "Cancelled", "Rejected"].includes(order_status) && (!admin_remark || admin_remark.trim() === "")) {
            return res.status(400).json({
                message: `Admin remark is required to mark order as ${order_status}.`
            });
        }

        // Prevent invalid status transition to Confirmed
        if (order_status === "Confirmed") {
            if (!["Pending", "Processing"].includes(order.order_status)) {
                return res.status(400).json({
                    message: `Order cannot be marked as Confirmed from status ${order.order_status}.`
                });
            }
        }

        // Restore stock for cancelled orders
        if (["Cancelled", "Rejected"].includes(order_status)) {
            await restoreStockForCancelledOrRejectedOrder(order._id);
        }

        // Update order status
        order.order_status = order_status;

        // Set admin_remark only for Processing, Cancelled, or Rejected
        if (["Processing", "Cancelled", "Rejected"].includes(order_status) && admin_remark) {
            order.admin_remark = admin_remark;
        }

        // When the order is marked as Delivered, update payment_status to Paid (Only for COD)
        if (order.payment_method === "COD" && order_status === "Delivered") {
            order.payment_status = "Paid";
        }

        // If the order status is "Rejected," send a rejection email
        if (order_status === "Rejected") {
            const user = await User.findById(order.user_id);
            await sendOrderRejectionEmail(user.email, order.order_number, user); // Send rejection email
        }

        await order.save();

        // Shiprocket Integration - Create Order only when status is Shipped
        if (order_status === "Shipped") {
            await sendToShiprocket(order._id);
        }

        // Log the update of order status by admin
        await logAction({
            action_type: "UPDATE_ORDER_STATUS",
            admin_id: req.user || null,
            metadata: {
                order_number: order.order_number,
                order_status,
                admin_remark
            }
        });

        await Notification.create({
            userId: order.user_id,
            type: "System",
            message: `Order #${order.order_number} status changed to ${order_status}.`,
            targetUrl: `/orders/${order._id}`,
            priority: "Medium",
        });

        req.io.to(order.user_id.toString()).emit("notification", {
            type: "Admin",
            message: `Order #${order.order_number} is now ${order_status}.`,
        });

        req.io.emit("orderStatusUpdate", {
            message: `#${order.order_number}: ${order_status}`
        });

        res.status(200).json({
            message: "Order status updated!",
            data: order
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Orders (Admin)
const getAllOrders = async (req, res) => {
    try {
        // Fetch all orders
        const orders = await Order.find()
            .populate("user_id", "name email phone_number")
            .populate(
                "shipping_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            )
            .populate(
                "billing_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            )
            .sort({ createdAt: -1 })
            .lean(); // Convert to plain objects

        // Fetch all order items in a single query
        let orderItems = await OrderItem.find({ order_id: { $in: orders.map(o => o._id) } })
            .populate("product_id", "product_name product_type")
            .lean(); // Convert to plain objects

        // Process each order and its items
        for (let item of orderItems) {
            if (!item.product_id || !item.variant_id) {
                continue; // Skip items where variant_id is not present (Simple Products)
            }

            const product = await Product.findById(item.product_id._id).lean();
            if (!product || !product.product_variants) {
                continue;
            }

            // Find only the matching variant from the `product_variants` array
            const variant = product.product_variants.find(
                (v) => v._id.toString() === item.variant_id.toString()
            );

            if (variant) {
                // Fetch attributes from ProductAttribute
                const attributes = await ProductAttribute.find({
                    _id: { $in: variant.attribute_id }
                }).select("attribute_name attribute_value");

                item.variant_id = {
                    _id: variant._id,
                    price: variant.price,
                    compare_price: variant.compare_price,
                    variant_status: variant.variant_status,
                    variant_stock_availability: variant.variant_stock_availability,
                    sku: variant.sku,
                    image: variant.image,
                    gallery_image: variant.gallery_image,
                    attributes: attributes
                };
            }
        }

        // ======================= Start: Applied Coupons Logic =======================

        // Fetch all applied coupons where order_id is in current orders
        const appliedCoupons = await AppliedCoupons.find({
            order_id: { $in: orders.map(o => o._id) }
        })
            .populate({
                path: "discount_coupon_id",
                select: "discount_category method discount_value"
            })
            .lean();

        // Map applied coupons to corresponding orders
        const appliedCouponMap = {};
        appliedCoupons.forEach(coupon => {
            const orderIdStr = coupon.order_id.toString();
            if (!appliedCouponMap[orderIdStr]) {
                appliedCouponMap[orderIdStr] = [];
            }
            appliedCouponMap[orderIdStr].push(coupon);
        });

        // ======================= End: Applied Coupons Logic =======================

        // Format orders with their respective items
        const formattedOrders = orders.map(({ cart_id, ...order }) => {
        const rawCoupons = appliedCouponMap[order._id.toString()] || [];

        // Filter out unwanted fields from each coupon
        const filteredCoupons = rawCoupons.map(({ user_id, order_id, coupon_type, createdAt, updatedAt, __v, ...rest }) => rest);

        return {
            ...order,
            applied_coupon_id: filteredCoupons,
            orderItem: orderItems
                .filter(item => item.order_id.toString() === order._id.toString())
                .map(({ order_id, ...rest }) => rest)
            };
        });

        

        res.status(200).json({
            message: "Orders retrieved successfully!",
            data: formattedOrders
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Order by Order ID
const getOrderByOrderId = async (req, res) => {
    try {
        const { order_id } = req.params;

        // Fetch Order Details
        const order = await Order.findById(order_id)
            .populate("user_id", "name email phone_number")
            .populate(
                "shipping_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            )
            .populate(
                "billing_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            );

        if (!order) {
            return res.status(404).json({ message: "Order not found!" });
        }

        // Fetch Order Items
        let orderItems = await OrderItem.find({ order_id })
            .populate("product_id", "product_name product_type")
            .lean(); // Convert to plain objects

        // Populate `variant_id` manually
        for (let item of orderItems) {
            if (!item.product_id || !item.variant_id) {
                continue; // Skip items where variant_id is not present (Simple Products)
            }

            const product = await Product.findById(item.product_id._id).lean();
            if (!product || !product.product_variants) {
                continue;
            }

            // Find only the matching variant from the `product_variants` array
            const variant = product.product_variants.find(
                (v) => v._id.toString() === item.variant_id.toString()
            );

            if (variant) {
                // Fetch attributes from ProductAttribute
                const attributes = await ProductAttribute.find({
                    _id: { $in: variant.attribute_id }
                }).select("attribute_name attribute_value");

                item.variant_id = {
                    _id: variant._id,
                    price: variant.price,
                    compare_price: variant.compare_price,
                    // variant_status: variant.variant_status,
                    // variant_stock_availability: variant.variant_stock_availability,
                    sku: variant.sku,
                    image: variant.image,
                    gallery_image: variant.gallery_image,
                    attributes: attributes
                };
            }
        }

        // ======================= Start: Applied Coupons Logic =======================

        const appliedCoupons = await AppliedCoupons.find({
            order_id: order._id
        })
            .populate({
                path: "discount_coupon_id",
                select: "discount_category method discount_value"
            })
            .lean();

        // Filter out unwanted fields
        const filteredCoupons = appliedCoupons.map(({ user_id, order_id, coupon_type, createdAt, updatedAt, __v, ...rest }) => rest);

        // ======================= End: Applied Coupons Logic =======================

        const { cart_id, ...filteredOrder } = order.toObject();

        res.status(200).json({
            message: "Order retrieved successfully!",
            data: {
                order: {
                    ...filteredOrder,
                    applied_coupon_id: filteredCoupons // Injecting final coupon data here
                },
                orderItem: orderItems.map(({ order_id, ...rest }) => rest)
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get Order by User ID
const getOrdersByUserId = async (req, res) => {
    try {
        const { user_id } = req.params;

        // Fetch all orders for the given user
        const orders = await Order.find({ user_id })
            .populate(
                "shipping_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            )
            .populate(
                "billing_address",
                "address_type address_name street city state phone_number alternative_phone_number"
            )
            .sort({ createdAt: -1 })
            .lean(); // Convert to plain objects

        if (orders.length === 0) {
            return res.status(404).json({ message: "No orders found!" });
        }

        // Fetch all order items in a single query
        let orderItems = await OrderItem.find({ order_id: { $in: orders.map(o => o._id) } })
            .populate("product_id", "product_name product_type")
            .lean(); // Convert to plain objects

        // Process each order and its items
        for (let item of orderItems) {
            if (!item.product_id || !item.variant_id) {
                continue; // Skip items where variant_id is not present (Simple Products)
            }

            const product = await Product.findById(item.product_id._id).lean();
            if (!product || !product.product_variants) {
                continue;
            }

            // Find only the matching variant from the `product_variants` array
            const variant = product.product_variants.find(
                (v) => v._id.toString() === item.variant_id.toString()
            );

            if (variant) {
                // Fetch attributes from ProductAttribute
                const attributes = await ProductAttribute.find({
                    _id: { $in: variant.attribute_id }
                }).select("attribute_name attribute_value");

                item.variant_id = {
                    _id: variant._id,
                    price: variant.price,
                    compare_price: variant.compare_price,
                    // variant_status: variant.variant_status,
                    // variant_stock_availability: variant.variant_stock_availability,
                    sku: variant.sku,
                    image: variant.image,
                    gallery_image: variant.gallery_image,
                    attributes: attributes
                };
            }
        }

        // ======================= Start: Applied Coupons Logic =======================

        const appliedCoupons = await AppliedCoupons.find({
            order_id: { $in: orders.map(o => o._id) }
        })
            .populate({
                path: "discount_coupon_id",
                select: "discount_category method discount_value"
            })
            .lean();

        const appliedCouponMap = {};
        appliedCoupons.forEach(coupon => {
            const key = coupon.order_id.toString();
            if (!appliedCouponMap[key]) appliedCouponMap[key] = [];
            appliedCouponMap[key].push(coupon);
        });

        // ======================= End: Applied Coupons Logic =======================

        // Format orders with their respective items
        const formattedOrders = orders.map(({ cart_id, ...order }) => {
            const rawCoupons = appliedCouponMap[order._id.toString()] || [];

            // Filter out unwanted fields from each coupon
            const filteredCoupons = rawCoupons.map(({ user_id, order_id, coupon_type, createdAt, updatedAt, __v, ...rest }) => rest);

            return {
                ...order,
                applied_coupon_id: filteredCoupons,
                orderItem: orderItems
                    .filter(item => item.order_id.toString() === order._id.toString())
                    .map(({ order_id, ...rest }) => rest)
            };
        });

        res.status(200).json({
            message: "Orders retrieved successfully!",
            data: formattedOrders
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// User Cancel Order by Order ID
const userCancelOrderById = async (req, res) => {
    try {

        const { user_id, order_id } = req.params;
        const { customer_cancel_order_remark } = req.body; // Added to extract customer remark

        // Find order by user ID and Order Id
        const order = await Order.findOne({ _id: order_id, user_id });
        if (!order) {
            return res.status(404).json({
                message: "Order not found for this user!"
            });
        }

        // Prevent cancellation if the order is already shipped, delivered, cancelled or rejected
        if (["Shipped", "Delivered", "Cancelled", "Rejected"].includes(order.order_status)) {
            return res.status(400).json({
                message: `Order can not be canceled as it is already ${order.order_status}.`
            });
        }

        // If customer did not provide a remark, show a message
        if (!customer_cancel_order_remark || customer_cancel_order_remark.trim() === "") {
            return res.status(400).json({
                message: "Customer remark is required to cancel the order."
            });
        }

        // Update order status to Cancelled
        order.order_status = "Cancelled";

        // If it's COD, mark payment as "Cancelled"
        if (order.payment_method === "COD") {
            order.payment_status = "Cancelled";
        }

        // Set customer cancel order remark
        order.customer_cancel_order_remark = customer_cancel_order_remark;

        await order.save();

        // Log the user-initiated order cancellation
        await logAction({
            action_type: "USER_CANCEL_ORDER",
            user_id,
            metadata: {
                order_number: order.order_number,
                order_status: order.order_status,
                payment_status: order.payment_status,
                customer_cancel_order_remark: order.customer_cancel_order_remark
            }
        });

        await Notification.create({
            userId: order.user_id,
            type: "System",
            message: `Your order #${order.order_number} has been cancelled.`,
            targetUrl: `/orders/${order._id}`,
            priority: "Low",
        });
        req.io.to(order.user_id.toString()).emit("notification", {
            type: "System",
            message: `Order #${order.order_number} has been cancelled.`,
        });
          
        // Find the cart associated with this order
        const cart = await Cart.findById(order.cart_id);
        if (cart) {
            // Remove all items from Cart
            await CartItem.deleteMany({ cart_id: cart._id });

            // Reset `total_cart_price` to 0
            cart.total_cart_price = 0;
            await cart.save();
        }

        // Restore stock for cancelled orders
        await restoreStockForCancelledOrRejectedOrder(order._id);

        res.status(200).json({
            message: "Order cancelled successfully! Cart cleared.",
            data: {
                order,
                cart_status: "Cleared",
                total_cart_price: 0
            }
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




module.exports = {
    productCheckout,
    updateOrderStatus,
    getAllOrders,
    getOrderByOrderId,
    getOrdersByUserId,
    userCancelOrderById,
};
