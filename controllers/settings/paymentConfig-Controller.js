const PaymentConfig = require("../../models/settings/PaymentConfig");

// Get Current Payment Configuration
const getPaymentConfig = async (req, res) => {
  try {
    let config = await PaymentConfig.findOne();

    if (!config) {
      config = await PaymentConfig.create({});
    }

    return res.status(200).json({
      message: "Payment configuration fetched successfully!",
      data: config,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Update Payment Configuration (No else used)
const updatePaymentConfig = async (req, res) => {
  try {
    const { cod_enabled, razorpay_enabled, phonepe_enabled, icici_enabled } =
      req.body;

    let config = await PaymentConfig.findOne();

    if (!config) {
      config = await PaymentConfig.create({
        cod_enabled,
        razorpay_enabled,
        phonepe_enabled,
        icici_enabled,
      });

      return res.status(200).json({
        message: "Payment configuration created successfully!",
        data: config,
      });
    }

    // Update fields only if they are provided
    if (cod_enabled !== undefined) {
      config.cod_enabled = cod_enabled;
    }

    if (razorpay_enabled !== undefined) {
      config.razorpay_enabled = razorpay_enabled;
    }

    if (phonepe_enabled !== undefined) {
      config.phonepe_enabled = phonepe_enabled;
    }

    if (icici_enabled !== undefined) {
      config.icici_enabled = icici_enabled;
    }

    await config.save();

    return res.status(200).json({
      message: "Payment configuration updated successfully!",
      data: config,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getPaymentConfig,
  updatePaymentConfig,
};
