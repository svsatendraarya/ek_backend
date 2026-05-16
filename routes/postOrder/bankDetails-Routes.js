// routes/postOrder/bankDetails-Routes.js

const express = require("express");
const router = express.Router();

const {
    upsertBankDetails,
    getMyBankDetails,
} = require("../../controllers/postOrder/bankDetails-Controller");


// ---- Bank details (user scoped) ----

// Create / Update bank details for COD refunds
router.post("/", upsertBankDetails);

// Get bank details of a user
router.get("/:user_id", getMyBankDetails);


module.exports = router;
