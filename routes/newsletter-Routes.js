const express = require("express");
const router = express.Router();

const {
    subscribeNewsletter,
    getAllSubscribers,
    unsubscribeByEmail
} = require("../controllers/newsletter-Controller");


// Subscribe to Newsletter
router.post("/", subscribeNewsletter);

// Get All Subscribers
router.get("/all", getAllSubscribers);

// Unsubscribe by Email
router.put("/unsubscribe/:email", unsubscribeByEmail);

module.exports = router;