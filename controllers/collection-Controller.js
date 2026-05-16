const Collection = require("../models/Collection");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");



// Create a new Collection with Image Upload
const createCollection = async (req, res) => {
    try {
        const { collection_name, page_link } = req.body;

        // Validate collection_name
        if (!collection_name) {
            return res.status(400).json({
                message: "Collection name is required"
            });
        }

        // Prevent duplicate collection names
        const existingCollection = await Collection.findOne({ collection_name });
        if (existingCollection) {
            return res.status(400).json({
                message: "This collection name already exists"
            });
        }

        // Upload image if provided
        const imageFile = req.files?.find(f => f.fieldname === "collection_image");
        const uploadedImage = imageFile ? await uploadFile(imageFile, "collections", true) : null;

        // Save new collection
        const newCollection = new Collection({
            collection_name,
            collection_image: uploadedImage,
            page_link,
        });

        await newCollection.save();

        res.status(201).json({
            message: "Collection created", data: newCollection
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all Collections
const getAllCollections = async (req, res) => {
    try {
        const collections = await Collection.find();

        // Check if collections exist
        if (!collections || collections.length === 0) {
            return res.status(404).json({ message: "No collections found" });
        }

        res.status(200).json({
            message: "Collections fetched", data: collections
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Collection By ID
const getCollectionById = async (req, res) => {
    try {
        const collection = await Collection.findById(req.params.id);

        if (!collection) {
            return res.status(404).json({ message: "Collection not found" });
        }

        res.status(200).json({
            message: "Collection fetched", data: collection
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Collection By ID (including Image)
const updateCollectionById = async (req, res) => {
    try {
        const { collection_name, page_link } = req.body;

        // Find existing collection by ID
        const collection = await Collection.findById(req.params.id);
        if (!collection) {
            return res.status(404).json({ message: "Collection not found" });
        }

        // Prevent duplicate collection_name in another record
        const existingCollection = await Collection.findOne({ collection_name });
        if (existingCollection && existingCollection._id.toString() !== req.params.id) {
            return res.status(400).json({
                message: "This collection name already exists"
            });
        }

        let updatedData = {};
        if (collection_name) updatedData.collection_name = collection_name;
        if (page_link) updatedData.page_link = page_link;

        // If new image is uploaded, replace old image from S3
        const imageFile = req.files?.find(f => f.fieldname === "collection_image");
        if (imageFile) {
            const uploadedImage = await uploadFile(imageFile, "collections", true);
            if (collection.collection_image) {
                await deleteFile(collection.collection_image); // Delete old image
            }
            updatedData.collection_image = uploadedImage;
        }

        // Update collection with new data
        const updated = await Collection.findByIdAndUpdate(
            req.params.id,
            updatedData,
            { new: true }
        );

        res.status(200).json({
            message: "Collection updated",
            data: updated 
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Collection By ID
const deleteCollectionById = async (req, res) => {
    try {
        const collection = await Collection.findById(req.params.id);
        if (!collection) {
            return res.status(404).json({ message: "Collection not found" });
        }

        if (collection.collection_image) {
            await deleteFile(collection.collection_image);
        }

        await Collection.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Collection deleted",
            data: collection
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export the module
module.exports = {
    createCollection,
    getAllCollections,
    getCollectionById,
    updateCollectionById,
    deleteCollectionById
};
