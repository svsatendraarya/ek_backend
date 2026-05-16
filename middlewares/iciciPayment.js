const crypto = require("crypto");
const dotenv = require("dotenv");

dotenv.config();

const generateTxnRefNo = () => {
    return `TXN${Date.now()}`;
};

const generatePaymentPayload = (order, user) => {
    return {
        TxnRefNo: generateTxnRefNo(),
        Amount: order.total_order_price,
        Currency: "356",
        MerchantId: process.env.ICICI_MERCHANTID,
        TerminalId: process.env.ICICI_TERMINALID,
        TxnType: "Pay",
        OrderInfo: `ORDER-${order._id}`,
        Email: user.email,
        Phone: user.phone_number
    };
};

const encryptPayload = (payload) => {
    const encKey = process.env.ICICI_ENC_KEY;
    const jsonString = JSON.stringify(payload);
    const cipher = crypto.createCipheriv("aes-128-ecb", Buffer.from(encKey, "hex"), null);
    let encrypted = cipher.update(jsonString, "utf8", "hex");
    encrypted += cipher.final("hex");
    return encrypted;
};

module.exports = { generatePaymentPayload, encryptPayload };
