const ProductCategory = require("../models/ProductCategory");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");


// Create a new product category
const createProductCategory = async (req, res) => {
    try {
        const { category_name } = req.body;

        if (!category_name) {
            return res.status(400).json({ message: "Category name is required" });
        }

        const existingCategory = await ProductCategory.findOne({ category_name });
        if (existingCategory) {
            return res.status(400).json({ message: "Category already exists" });
        }

        let uploadedImage = null;
        const imageFile = req.files?.find(file => file.fieldname === "category_image");
        if (imageFile) {
            uploadedImage = await uploadFile(imageFile, "category");
        }


        const newCategory = new ProductCategory({
            category_name,
            category_image: uploadedImage
        });

        await newCategory.save();

        res.status(201).json({
            message: "Category created successfully!",
            data: newCategory
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all product categories
const getAllProductCategories = async (req, res) => {
    try {
        const categories = await ProductCategory.find();

        res.status(200).json({
            message: "All categories fetched successfully!",
            data: categories
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get a product category by id
const getProductCategoryById = async (req, res) => {
    try {
        const category = await ProductCategory.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        res.status(200).json({
            message: "Category fetched successfully!",
            data: category,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update product category (only category_name & category_image)
const updateProductCategoryById = async (req, res) => {
    try {
        const { id } = req.params;
        const { category_name } = req.body;

        let updatedData = {};

        const category = await ProductCategory.findById(id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        // Check if category_name already exists in DB (excluding current category)
        if (category_name) {
            const existingCategory = await ProductCategory.findOne({ 
                category_name: category_name, 
                _id: { $ne: id }
            });

            if (existingCategory) {
                return res.status(400).json({ message: "Category name already exists!" });
            }

            updatedData.category_name = category_name;
        }

        // Handle category image update
        if (req.files?.some(file => file.fieldname === "category_image")) {
            const imageFile = req.files.find(file => file.fieldname === "category_image");
            const uploadedImage = await uploadFile(imageFile, "category");

            if (category.category_image) {
                await deleteFile(category.category_image);
            }

            updatedData.category_image = uploadedImage;
        }

        // Handle removal of category image if requested
        if (req.body.removeImage === "true" && category.category_image) {
            await deleteFile(category.category_image);
            updatedData.category_image = null;
        }

        const updatedCategory = await ProductCategory.findByIdAndUpdate(
            id, 
            updatedData,
            { new: true }
        );

        res.status(200).json({
            message: "Category updated successfully!",
            data: updatedCategory
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete a Product Category
const deleteProductCategoryById = async (req, res) => {
    try {
        const { id } = req.params;

        const category = await ProductCategory.findById(id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        // Delete category image from AWS S3
        await deleteFile(category.category_image);

        // Delete category from DB
        await ProductCategory.findByIdAndDelete(id);

        res.status(200).json({
            message: "Category deleted successfully!",
            data: category
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Add a new sub-category
const addSubCategory = async (req, res) => {
    try {
        const { category_id } = req.params;
        const { sub_category_name } = req.body;

        const category = await ProductCategory.findById(category_id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        let uploadedImage = null;
        const imageFile = req.files?.find(file => file.fieldname === "sub_category_image");
        if (imageFile) {
            uploadedImage = await uploadFile(imageFile, "category");
        }

        category.sub_categories.push({
            sub_category_name,
            sub_category_image: uploadedImage // Can be null
        });

        await category.save();

        res.status(201).json({
            message: "Sub-category added successfully!",
            data: category
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update a specific sub-category
const updateSubCategory = async (req, res) => {
    try {
        const { category_id, sub_category_id } = req.params;
        const { sub_category_name } = req.body;

        const category = await ProductCategory.findById(category_id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        const subCategory = category.sub_categories.id(sub_category_id);
        if (!subCategory) {
            return res.status(404).json({ message: "Sub-category not found" });
        }

        if (sub_category_name) {
            subCategory.sub_category_name = sub_category_name;
        }

        if (req.files?.some(file => file.fieldname === "sub_category_image")) {
            const imageFile = req.files.find(file => file.fieldname === "sub_category_image");
            const uploadedImage = await uploadFile(imageFile, "category");

            if (subCategory.sub_category_image) {
                await deleteFile(subCategory.sub_category_image);
            }

            subCategory.sub_category_image = uploadedImage;
        }

        // Handle removal of subcategory image if requested
        if (req.body.removeSubImage === "true" && subCategory.sub_category_image) {
            await deleteFile(subCategory.sub_category_image);
            subCategory.sub_category_image = null;
        }

        await category.save();

        res.status(200).json({
            message: "Sub-category updated successfully!",
            data: category
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Remove a specific sub-category
const removeSubCategory = async (req, res) => {
    try {
        const { category_id, sub_category_id } = req.params;

        const category = await ProductCategory.findById(category_id);
        if (!category) {
            return res.status(404).json({ message: "Category not found" });
        }

        const subCategory = category.sub_categories.id(sub_category_id);
        if (!subCategory) {
            return res.status(404).json({ message: "Sub-category not found" });
        }

        // Delete sub-category image from AWS S3
        await deleteFile(subCategory.sub_category_image);

        category.sub_categories = category.sub_categories.filter(sub => sub._id.toString() !== sub_category_id);
        await category.save();

        res.status(200).json({
            message: "Sub-category removed successfully!",
            data: category
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createProductCategory,
    getAllProductCategories,
    getProductCategoryById,
    updateProductCategoryById,
    deleteProductCategoryById,
    addSubCategory,
    updateSubCategory,
    removeSubCategory
};
