const ProductAttribute = require("../models/ProductAttribute");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");


// Create a new Product Attribute with Image Upload
const createProductAttribute = async (req, res) => {
    try {
        const { attribute_name, attribute_value } = req.body;

        // Check if the same attribute_name has the same attribute_value
        const existingAttribute = await ProductAttribute.findOne({
            attribute_name,
            attribute_value
        });

        if (existingAttribute) {
            return res.status(400).json({
                message: "This attribute value already exists for the given attribute name"
            });
        }

        let uploadedImage = null;
        const imageFile = req.files?.find(file => file.fieldname === "attribute_image");
        if (imageFile) {
            uploadedImage = await uploadFile(imageFile, "attributes", true);
        }

        // Create new attribute
        const newAttribute = new ProductAttribute({
            attribute_name,
            attribute_value,
            attribute_image: uploadedImage // Can be null
        });

        await newAttribute.save();

        res.status(201).json({
            message: "Product Attribute created successfully",
            data: newAttribute
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all Product Attributes
const getAllProductAttributes = async (req, res) => {
    try {
        const attributes = await ProductAttribute.find();

        res.status(200).json({
            message: "All Product Attributes fetched successfully!",
            data: attributes
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get a single Product Attribute by ID
const getProductAttributeById = async (req, res) => {
    try {
        const attribute = await ProductAttribute.findById(req.params.id);
        if (!attribute) {
            return res.status(404).json({
                message: "Product Attribute not found"
            });
        }

        res.status(200).json({
            message: "Product Attribute fetched successfully!",
            data: attribute
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Update a Product Attribute by ID (including Image)
const updateProductAttributeById = async (req, res) => {
    try {
        const { id } = req.params;
        const { attribute_name, attribute_value } = req.body;
        let updatedData = {};

        const attribute = await ProductAttribute.findById(id);
        if (!attribute) {
            return res.status(404).json({ message: "Product Attribute not found" });
        }

        // Check if another attribute already has the same name & value
        if (attribute_name || attribute_value) {
            const existingAttribute = await ProductAttribute.findOne({
                attribute_name: attribute_name || attribute.attribute_name,
                attribute_value: attribute_value || attribute.attribute_value,
                _id: { $ne: id } // Exclude the current attribute from the check
            });

            if (existingAttribute) {
                return res.status(400).json({ message: "This attribute value already exists for the given attribute name" });
            }

            if (attribute_name) {
                updatedData.attribute_name = attribute_name;
            }
            if (attribute_value) {
                updatedData.attribute_value = attribute_value;
            }
        }

        // Handle image update
        if (req.files?.some(file => file.fieldname === "attribute_image")) {
            const imageFile = req.files.find(file => file.fieldname === "attribute_image");

            // Upload image to S3 (only images allowed)
            const uploadedImage = await uploadFile(imageFile, "attributes", true);

            if (attribute.attribute_image) {
                await deleteFile(attribute.attribute_image);
            }

            updatedData.attribute_image = uploadedImage;
        }

        const updatedAttribute = await ProductAttribute.findByIdAndUpdate(
            id,
            updatedData,
            { new: true }
        );

        // Return updated attribute
        res.status(200).json({
            message: "Product Attribute updated successfully!",
            data: updatedAttribute
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete a Product Attribute by ID
const deleteProductAttributeById = async (req, res) => {
    try {
        const { id } = req.params;
        const attribute = await ProductAttribute.findById(id);

        if (!attribute) {
            return res.status(404).json({ message: "Product Attribute not found" });
        }

        // Delete attribute image from AWS S3
        await deleteFile(attribute.attribute_image);

        // Delete attribute from DB
        await ProductAttribute.findByIdAndDelete(id);

        res.status(200).json({
            message: "Product Attribute deleted successfully!",
            data: attribute
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export the module
module.exports = {
    createProductAttribute,
    getAllProductAttributes,
    getProductAttributeById,
    updateProductAttributeById,
    deleteProductAttributeById
};
