const Newsletter = require("../models/Newsletter");


// Subscribe to Newsletter
const subscribeNewsletter = async (req, res) => {
    try {
        const {email, name } = req.body;

        if (!email) {
            return res.status(400).json({ message: "Email is required" });
        }

        // Check if the email already exists
        const existingSubscriber = await Newsletter.findOne({ email });
        if (existingSubscriber) {
            return res.status(400).json({ message: "Email already subscribed" });
        }

        // Create a new subscription
        const newSubscriber = new Newsletter({
            email,
            name: name || null, // Optional name field
            status: 'Active' // Default status
        });

        await newSubscriber.save();

        res.status(201).json({ 
            message: "Subscribed successfully",
            data: newSubscriber
        });

    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
};




// Get All Newsletter Subscribers
const getAllSubscribers = async (req, res) => {
    try {
        const subscribers = await Newsletter.find();

        res.status(200).json({
            message: "Subscribers fetched successfully",
            data: subscribers
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Unsubscribe by Email
const unsubscribeByEmail = async (req, res) => {
    try {
        const { email } = req.params;

        const unsubscribed = await Newsletter.findOneAndUpdate(
            { email },
            { status: 'Unsubscribed' },
            { new: true } // Return the updated document
        );

        if (!unsubscribed) {
            return res.status(404).json({ message: "Subscriber not found" });
        }

        res.status(200).json({
            message: "Unsubscribed successfully",
            data: unsubscribed
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export the functions
module.exports = {
    subscribeNewsletter,
    getAllSubscribers,
    unsubscribeByEmail
};
