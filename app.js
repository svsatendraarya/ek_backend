const express = require('express');
const mongoose = require("mongoose");
const http = require("http");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { Server } = require("socket.io");
require('dotenv').config();


// Import Routes
const userRoutes = require("./routes/user-Routes");
const productRoutes = require("./routes/product-Routes");
const productCategoryRoutes = require("./routes/productCategory-Routes");
const productAttributeRoutes = require("./routes/productAttribute-Routes");
const cartRoutes = require("./routes/cart-Routes");
const shippingAddressRoutes = require("./routes/shippingAddress-Routes");
const billingAddressRoutes = require("./routes/billingAddress-Routes");
const orderRoutes = require("./routes/order-Routes");
const taxRoutes = require("./routes/tax-Routes");
const wishlistRoutes = require("./routes/wishlist-Routes");
const menuRoutes = require("./routes/menu-Routes");
const bannerRoutes = require("./routes/banner-Routes");
const collectionRoutes = require("./routes/collection-Routes");
const completeLookRoutes = require("./routes/completeLook-Routes");
const sizeChartRoutes = require("./routes/sizeChart-Routes");
const reviewRoutes = require("./routes/review-Routes");
const recentCollectionRoutes = require("./routes/recentCollection-Routes");
const shippingRateRoutes = require("./routes/shippingRate-Routes");
const offerCarouselRoutes = require("./routes/offerCategoryCarousel-Routes");
const newsletterRoutes = require("./routes/newsletter-Routes");
const globCurrencyRoutes = require("./routes/globalCurrency-Routes");
const blogRoutes = require("./routes/blog-Routes");
const notificationRoutes = require("./routes/notification-Routes");
const customerSupport = require("./routes/customerSupport-Routes");
const auditLogRoutes = require("./routes/auditLog-Routes");
const shiprocketRoutes = require("./routes/shiprocket-Routes");
const invoiceRoutes = require("./routes/invoice-Routes");
const paymentConfigRoutes = require("./routes/settings/paymentConfig-Routes");
const userSettingRoutes = require("./routes/settings/userSetting-Routes");
const announcementRoutes = require("./routes/announcement-Routes");
const bankDetailsRoutes = require("./routes/postOrder/bankDetails-Routes");
const returnOrderRoutes = require("./routes/postOrder/returnOrder-Routes");
const exchangeOrderRoutes = require("./routes/postOrder/exchangeOrder-Routes");

// Discount Coupons Routes
const productDiscountRoutes = require("./routes/coupons/productDiscount-Routes");
const orderDiscountRoutes = require("./routes/coupons/orderDiscount-Routes");
const shippingDiscountRoutes = require("./routes/coupons/shippingDiscount-Routes");
const buyXgetYRoutes = require("./routes/coupons/buyXgetY-Routes");
const couponsRoutes = require("./routes/coupons/coupons-Routes");
const appliedCouponRoutes = require("./routes/coupons/appliedCoupon-Routes");


const app = express();
app.set("trust proxy", true);
// Create a HTTP Server
const server = http.createServer(app);


// Initialize Socket.IO server
const io = new Server(server, {
    cors: {
        origin: "*", // Replace with your frontend origin in production
        methods: ["GET", "POST"],
        allowedHeaders: ["Authorization"], // Add if required
        credentials: true,
    },
    transports: ["websocket", "polling"], // Ensure WebSocket support
});


// Middleware

app.use((req, res, next) => {
    req.io = io;
    next();
});

app.use(express.json({ limit: "500mb" }));
app.use(express.urlencoded({ extended: true, limit: "500mb" }));
app.use(cookieParser());

// ************* CORS Middleware Approaches ************

// ******* Not allow credentials in this CORS case *****
// app.use(cors({
//     origin: "*", // Allow all origins
//     credentials: true, // Allow cookies in requests
//     methods: ["GET", "POST", "PUT", "DELETE"], // Allow only GET, POST, PUT, DELETE methods
//     allowedHeaders: ["Content-Type", "Authorization"], // Allow only Content-Type and Authorization headers
// }));  

// ***For Development** CORS
app.use(
    cors({
        origin: (origin, callback) => {
        callback(null, origin); // Accept all origins
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

// ***For Production** CORS
// const allowedOrigins = [
//     "http://localhost:5173",
//     "https://your-prod-site.com",
// ];

// app.use(
//     cors({
//         origin: (origin, callback) => {
//         if (!origin || allowedOrigins.includes(origin)) {
//             callback(null, true);
//         } else {
//             callback(new Error("Not allowed by CORS"));
//         }
//         },
//         credentials: true,
//     })
// );


// Database Connection
mongoose.connect(process.env.MongoDB_URI,
).then(() => {
    console.log("Database Connected");
}).catch((err) => {
    console.error(err);
});


// Routes
app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/product-categories", productCategoryRoutes);
app.use("/api/product-attributes", productAttributeRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/shipping-address", shippingAddressRoutes);
app.use("/api/billing-address", billingAddressRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/product-discounts", productDiscountRoutes);
app.use("/api/order-discounts", orderDiscountRoutes);
app.use("/api/shipping-discounts", shippingDiscountRoutes);
app.use("/api/buy-x-get-y-discounts", buyXgetYRoutes);
app.use("/api/coupons", couponsRoutes);
app.use("/api/taxes", taxRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/apply-coupon", appliedCouponRoutes);
app.use("/api/menus", menuRoutes);
app.use("/api/banners", bannerRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/complete-looks", completeLookRoutes);
app.use("/api/size-charts", sizeChartRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/recent-collections", recentCollectionRoutes);
app.use("/api/shipping-rates", shippingRateRoutes)
app.use("/api/offer-carousel", offerCarouselRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/global-currencies", globCurrencyRoutes);
app.use("/api/blogs", blogRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/customer-support", customerSupport);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/shiprocket", shiprocketRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/payment-config", paymentConfigRoutes);
app.use("/api/user-settings", userSettingRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/bank-details", bankDetailsRoutes);
app.use("/api/return-orders", returnOrderRoutes);
app.use("/api/exchange-orders", exchangeOrderRoutes);

// --- Root
app.get("/", (req, res) => {
    res.send(
        "AWS Server is running. Welcome to the E-Commerce-Server...."
    );
});


// Handle Socket.IO Connections
io.on("connection", (socket) => {
    console.log("New client connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
    }); 
});


// Start the server
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
