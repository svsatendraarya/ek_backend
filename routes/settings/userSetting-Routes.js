const express = require("express");
const router = express.Router();
const {
    getUserStockLimit,
    updateUserStockLimit
} = require("../../controllers/settings/userSetting-Controller");

// current global stock_limit
router.get("/stock-limit", getUserStockLimit);

// update stock_limit for user explicitly
router.put("/stock-limit", updateUserStockLimit);

module.exports = router;
