// middlewares/emailTemplates/orderEmails.js

const generateOrderEmailHTML = ({ type, orderNumber, orderData, user }) => {

    if (type === "rejection") {
      return `
            <div style="font-family: Arial, sans-serif; background-color: #f4f4f4; padding: 30px;">
                <div style="max-width: 600px; background: white; margin: auto; padding: 20px; border-radius: 8px;">
                <div style="padding: 10px 0;">
                    <img src="https://estylishkart.com/logo.png" alt="EstylishKart Logo" style="height: 50px;" />
                </div>
                <h2 style="text-align: center; color: #d9534f;">Order Cancelled</h2>
                <p style="font-size: 16px;">Dear ${user.name},</p>
                <p>We regret to inform you that your order <strong>#${orderNumber}</strong> has been cancelled.</p>
                <p>We apologize for any inconvenience caused. If you have any questions, feel free to contact our support team.</p>
                <br/>
                <p>– EstylishKart Team</p>
                </div>
            </div>
        `;
    }

    if (type === "cancellation") {
        return `
            <div style="font-family: Arial, sans-serif; background-color: #f4f4f4; padding: 30px;">
                <div style="max-width: 600px; background: white; margin: auto; padding: 20px; border-radius: 8px;">
                <div style="padding: 10px 0;">
                    <img src="https://estylishkart.com/logo.png" alt="EstylishKart Logo" style="height: 50px;" />
                </div>
                <h2 style="text-align: center; color: #d9534f;">Order Cancelled</h2>
                <p style="font-size: 16px;">Dear Customer,</p>
                <p>Your order <strong>#${orderNumber}</strong> has been cancelled as per your request or system update.</p>
                <p>If you have any questions, feel free to contact our support team.</p>
                <br/>
                <p>– EstylishKart Team</p>
                </div>
            </div>
        `;
    }

    const { total_order_price, shipping_address, billing_address, order_items = [], payment_method } = orderData;

    const orderItemsHTML = order_items.map(item => `
        <tr>
        <td style="padding: 10px 0;">
            <strong>${item?.product_id?.product_name || "Product"}</strong><br/>
            Quantity: ${item.quantity}<br/>
            Price: ₹${item.total_item_price}
        </td>
        </tr>
    `).join("");

    const billingAddressHTML = billing_address && billing_address.address_name
        ? `
        ${billing_address.address_name}<br/>
        ${billing_address.street}<br/>
        ${billing_address.city}, ${billing_address.state} - ${billing_address.pincode}<br/>
        Phone: ${billing_address.phone_number}
        `
        : `<em>Same as shipping address</em>`;

    return `
        <div style="background-color: #f6f6f6; padding: 20px;">
            <table align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background: #fff; border-radius: 8px; padding: 20px; margin: auto;">
                <tr>
                <td>
                    <!-- Logo -->
                    <div style="text-align: left;">
                    <img src="https://estylishkart.com/logo.png" alt="EstylishKart Logo" style="height: 50px;" />
                    </div>

                    <!-- Title -->
                    <h2 style="text-align: center; color: #333;">Your order is confirmed</h2>

                    <!-- Order Info -->
                    <h3>Order Details</h3>
                    <p><strong>Order Number:</strong> ${orderNumber}</p>
                    <table width="100%" style="border-collapse: collapse;">
                    ${orderItemsHTML}
                    <tr>
                        <td style="padding-top: 10px; border-top: 1px solid #eee;"><strong>Total:</strong> ₹${total_order_price}</td>
                    </tr>
                    </table>

                    <!-- Shipping Address -->
                    <h4 style="margin-top: 20px;">Shipping Address</h4>
                    <p>${shipping_address?.address_name}<br/>
                    ${shipping_address?.street}<br/>
                    ${shipping_address?.city}, ${shipping_address?.state} - ${shipping_address?.pincode}<br/>
                    Phone: ${shipping_address?.phone_number}</p>

                    <!-- Billing Address -->
                    <h4 style="margin-top: 20px;">Billing Address</h4>
                    <p>${billingAddressHTML}</p>

                    <!-- Payment Method -->
                    <h4>Payment Method</h4>
                    <p>${payment_method}</p>

                    <!-- View Order Button -->
                    <div style="text-align: center; margin: 20px 30px;">
                        <a href="https://estylishkart.com/orders/${orderData._id}" 
                            style="display: inline-block; width: 100%; max-width: 240px; background: #000; color: #fff; padding: 12px 20px; text-decoration: none; border-radius: 4px; font-size: 16px;">
                            View Your Order
                        </a>
                    </div>

                    <p style="margin-top: 30px; font-size: 14px; color: #888;">– EstylishKart Team</p>
                </td>
                </tr>
            </table>
        </div>
    `;
};

module.exports = {
    generateOrderEmailHTML,
};
