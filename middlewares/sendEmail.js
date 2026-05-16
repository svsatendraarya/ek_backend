// middlewares/sendEmail.js:-

const nodemailer = require("nodemailer");
const { generateOrderEmailHTML } = require("./emailTemplates/orderEmails");

const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_SERVICE, // smtp.zoho.in
    port: parseInt(process.env.EMAIL_PORT) || 465,
    secure: process.env.EMAIL_SECURE === "true", // true for SSL
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

// Generic reusable email sender for user module
const sendGenericEmail = async ({ to, subject, html }) => {
    return transporter.sendMail({
        from: `"EstylishKart" <${process.env.EMAIL_USER}>`,
        to,
        subject,
        html,
    });
};

// Confirmation Email
const sendOrderConfirmationEmail = async (to, orderNumber, orderData, user) => {
    return transporter.sendMail({
        from: `"EstylishKart" <${process.env.EMAIL_USER}>`,
        to,
        subject: `Order Confirmation - Order #${orderNumber}`,
        html: generateOrderEmailHTML({
            type: "confirmation",
            orderNumber,
            orderData,
            user,
        }),
    });
};



// Cancellation Email
const sendOrderCancellationEmail = async (to, orderNumber) => {
    return transporter.sendMail({
        from: `"EstylishKart" <${process.env.EMAIL_USER}>`,
        to,
        subject: `Order Cancelled - Order #${orderNumber}`,
        html: generateOrderEmailHTML({ type: "cancellation", orderNumber }),
    });
};


// Rejection Email
const sendOrderRejectionEmail = async (to, orderNumber, user) => {
    return transporter.sendMail({
        from: `"EstylishKart" <${process.env.EMAIL_USER}>`,
        to,
        subject: `Order Cancelled - Order #${orderNumber}`,
        html: generateOrderEmailHTML({ 
            type: "rejection", 
            orderNumber, 
            user 
        }),
    });
};

module.exports = {
    sendGenericEmail,
    sendOrderConfirmationEmail,
    sendOrderCancellationEmail,
    sendOrderRejectionEmail,
};
