const RecentCollection = require("../models/RecentCollection");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");



// Create a new recent collection
const createRecentCollection = async (req, res) => {
    try {
        const { recent_collection_name, recent_collection_link } = req.body;

        // Check for required fields
        if (!recent_collection_name || !recent_collection_link) {
            return res.status(400).json({ message: "All fields are required" });
        }

        // Upload image if provided
        const imageFile = req.files?.find(f => f.fieldname === "recent_collection_image");
        const uploadedImage = imageFile ? await uploadFile(imageFile, "recent-collections", true) : null;

        // Create a new instance of the model
        const newCollection = new RecentCollection({ 
            recent_collection_name,
            recent_collection_image: uploadedImage,
            recent_collection_link,
        });

        // Save the new collection to the database
        await newCollection.save();

        // Send response
        res.status(201).json({ 
            message: "Recent collection created successfully!",
            data: newCollection,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all recent collections
const getAllRecentCollections = async (req, res) => {
    try {
        const collections = await RecentCollection.find();
        
        res.status(200).json({
            message: "Recent collections fetched successfully!",
            data: collections,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get a specific recent collection by ID
const getRecentCollectionById = async (req, res) => {
    try {
        const collection = await RecentCollection.findById(req.params.id);
        if (!collection) {
            return res.status(404).json({ message: "Recent collection not found" });
        }

        // Send response
        res.status(200).json({
            message: "Recent collection fetched successfully!",
            data: collection,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update a recent collection (including image replacement)
const updateRecentCollectionById = async (req, res) => {
    try {
        const { recent_collection_name, recent_collection_link } = req.body;

        const collection = await RecentCollection.findById(req.params.id);
        if (!collection) {
            return res.status(404).json({ message: "Recent collection not found" });
        }

        // Prepare updated fields
        let updatedData = {};
        if (recent_collection_name) updatedData.recent_collection_name = recent_collection_name;
        if (recent_collection_link) updatedData.recent_collection_link = recent_collection_link;

        // Handle new image upload
        const imageFile = req.files?.find(f => f.fieldname === "recent_collection_image");
        // If a new image is provided, upload it and delete the old one
        if (imageFile) {
            const uploadedImage = await uploadFile(imageFile, "recent-collections", true);
            if (collection.recent_collection_image) {
                await deleteFile(collection.recent_collection_image);
            }
            // Update the image URL in the updated data
            updatedData.recent_collection_image = uploadedImage;
        }

        // Update the collection in the database
        const updated = await RecentCollection.findByIdAndUpdate(
            req.params.id,
            updatedData,
            { new: true }
        );

        // Send response
        res.status(200).json({
            message: "Recent collection updated successfully!",
            data: updated,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete a recent collection
const deleteRecentCollectionById = async (req, res) => {
    try {
        const collection = await RecentCollection.findById(req.params.id);
        if (!collection) {
            return res.status(404).json({ message: "Recent collection not found" });
        }

        // Delete image from S3
        if (collection.recent_collection_image) {
            await deleteFile(collection.recent_collection_image);
        }

        // Delete the collection from the database
        await RecentCollection.findByIdAndDelete(req.params.id);

        // Send response
        res.status(200).json({
            message: "Recent collection deleted successfully!",
            data: collection,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export the functions
module.exports = {
    createRecentCollection,
    getAllRecentCollections,
    getRecentCollectionById,
    updateRecentCollectionById,
    deleteRecentCollectionById
};
