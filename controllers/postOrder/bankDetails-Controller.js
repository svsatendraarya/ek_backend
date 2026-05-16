// controllers/postOrder/bankDetails-Controller.js

const BankDetails = require("../../models/postOrder/BankDetails");

// Upsert bank details (create and update) (Used for COD Refund)
const upsertBankDetails = async (req, res) => {
    try {
        const {
            user_id,
            account_holder_name,
            account_number,
            ifsc_code,
            bank_name,
            branch_name,
            upi_id
        } = req.body;

        // Always need user_id
        if (!user_id) {
            return res.status(400).json({ message: "user_id is required." });
        }

        // Either UPI OR (all bank fields)
        const hasUpi = !!(upi_id && String(upi_id).trim());
        const hasAllBank =
            !!(account_holder_name && String(account_holder_name).trim()) &&
            !!(account_number && String(account_number).trim()) &&
            !!(ifsc_code && String(ifsc_code).trim()) &&
            !!(bank_name && String(bank_name).trim());

        if (!hasUpi && !hasAllBank) {
            return res.status(400).json({
                message: "Provide either upi_id OR all of account_holder_name, account_number, ifsc_code, bank_name."
            });
        }

        // Build update payload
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

        // Normalize to single path chosen by caller:
        // If UPI-only, ensure bank fields are unset
        if (hasUpi && !hasAllBank) {
            updatePayload.account_holder_name = undefined;
            updatePayload.account_number = undefined;
            updatePayload.ifsc_code = undefined;
            updatePayload.bank_name = undefined;
        }

        // If Bank-only, ensure UPI is unset
        if (!hasUpi && hasAllBank) {
            updatePayload.upi_id = undefined;
        }

        // Upsert per user
        const updated = await BankDetails.findOneAndUpdate(
            { user_id },
            { $set: updatePayload, $setOnInsert: { user_id } },
            { new: true, upsert: true, runValidators: true }
        );

        return res.status(200).json({
            message: "Bank details saved.",
            data: updated
        });

    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};




// Get bank details by user_id
const getMyBankDetails = async (req, res) => {
    try {
        const { user_id } = req.params;

        if (!user_id) {
            return res.status(400).json({ message: "user_id is required." });
        }

        const bankDetails = await BankDetails.findOne({ user_id });

        if (!bankDetails) {
            return res.status(404).json({
                message: "No bank details found for this user.",
                data: null
            });
        }

        return res.status(200).json({
            message: "Bank details fetched.",
            data: bankDetails
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};


module.exports = {
    upsertBankDetails,
    getMyBankDetails,
};
