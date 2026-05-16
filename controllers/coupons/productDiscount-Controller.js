const ProductDiscount = require("../../models/coupons/ProductDiscount");
const ProductCategory = require("../../models/ProductCategory");
const Product = require("../../models/Product");
const User = require("../../models/User");



// Function to validate required fields dynamically
const validateFields = (body, requiredFields) => {
    const missingFields = requiredFields.filter(field => !body[field]);
    return missingFields.length
        ? `Missing required fields: ${missingFields.join(", ")}`
        : null;
};

// Generic function to validate Object IDs dynamically
// Function to validate Object IDs dynamically, including ProductCategory sub-categories
const validateObjectIds = async (ids, Model, fieldName) => {
    if (!Array.isArray(ids) || ids.length === 0) return null;

    let validIds = [];

    if (Model.modelName === "ProductCategory") {
        const categories = await Model.find().select("_id sub_categories").lean();

        const parentCategoryIds = categories.map(cat => cat._id.toString());
        const subCategoryIds = categories.flatMap(cat =>
            cat.sub_categories.map(sub => sub._id.toString())
        );

        validIds = [...parentCategoryIds, ...subCategoryIds];
    } else {
        const validDocs = await Model.find({ _id: { $in: ids } }).select("_id").lean();
        validIds = validDocs.map(doc => doc._id.toString());
    }

    const invalidIds = ids.filter(id => !validIds.includes(id));

    return invalidIds.length
        ? `${fieldName} contains invalid IDs: ${invalidIds.join(", ")}`
        : null;
};



// Create a new Product Discount
const createProductDiscount = async (req, res) => {
    try {
        const {
            discount_category,
            method,
            title,
            code,
            coupon_description,
            discount_type,
            discount_value,
            applies_to,
            applicable_collections = [],
            applicable_products = [],
            once_per_order,
            minimum_purchase_requirements,
            minimum_purchase_amount,
            minimum_quantity,
            eligibility,
            specific_customers = [],
            max_discount_uses,
            limit_per_customer,
            combinations,
            start_date,
            end_date
        } = req.body;

        // Validate Required Fields Dynamically
        let requiredFields = [
            "discount_category", "method", "discount_type", "discount_value",
            "applies_to", "minimum_purchase_requirements", "start_date"
        ];

        // Validate method-specific fields
        if (method === "Discount Code") {
            requiredFields.push("eligibility", "code");

            if ("title" in req.body) {
                return res.status(400).json({ message: "Title should not be provided when method is 'Discount Code'." });
            }

            // Check if Discount Code already exists
            const existingDiscount = await ProductDiscount.findOne({ code });
            if (existingDiscount) {
                return res.status(400).json({
                    message: `Discount code '${code}' already exists. Please use a different code.`
                });
            }

            // If eligibility is "Specific Customers", specific_customers is required
            if (eligibility === "Specific Customers") {
                requiredFields.push("specific_customers");
                if (!specific_customers.length) {
                    return res.status(400).json({ message: "specific_customers field cannot be empty when eligibility is 'Specific Customers'." });
                }
            }

            if (eligibility === "All Customers" && "specific_customers" in req.body) {
                return res.status(400).json({ message: "specific_customers should not be provided when eligibility is 'All Customers'." });
            }
        }

        // Enforce "Automatic Discount" validation
        if (method === "Automatic Discount") {
            requiredFields.push("title");

            // Prevent "code" when method is "Automatic Discount"
            if ("code" in req.body) {
                return res.status(400).json({ message: "Code should not be provided when method is 'Automatic Discount'." });
            }
        }

        // Validate `applies_to`
        if (!["Specific Products", "Specific Collections"].includes(applies_to)) {
            return res.status(400).json({ message: "Invalid value for applies_to. Allowed values: 'Specific Products', 'Specific Collections'." });
        }

        // Ensure only one of `applicable_products` or `applicable_collections` is provided
        if (applies_to === "Specific Products") {
            requiredFields.push("applicable_products");
            if (applicable_products.length === 0) {
                return res.status(400).json({ message: "applicable_products is required when applies_to is 'Specific Products'." });
            }
            if (applicable_collections.length > 0) {
                return res.status(400).json({ message: "applicable_collections should not be provided when applies_to is 'Specific Products'." });
            }
        }

        if (applies_to === "Specific Collections") {
            requiredFields.push("applicable_collections");
            if (applicable_collections.length === 0) {
                return res.status(400).json({ message: "applicable_collections is required when applies_to is 'Specific Collections'." });
            }
            if (applicable_products.length > 0) {
                return res.status(400).json({ message: "applicable_products should not be provided when applies_to is 'Specific Collections'." });
            }
        }

        // Validate `minimum_purchase_requirements`
        if (!["No Minimum Requirements", "Minimum Purchase Amount", "Minimum Quantity of Items"].includes(minimum_purchase_requirements)) {
            return res.status(400).json({ message: "Invalid value for minimum_purchase_requirements. Allowed values: 'No Minimum Requirements', 'Minimum Purchase Amount', 'Minimum Quantity of Items'." });
        }

        if (minimum_purchase_requirements === "Minimum Purchase Amount") {
            requiredFields.push("minimum_purchase_amount");
            if (!minimum_purchase_amount) {
                return res.status(400).json({ message: "minimum_purchase_amount is required when minimum_purchase_requirements is 'Minimum Purchase Amount'." });
            }
        }

        if (minimum_purchase_requirements === "Minimum Quantity of Items") {
            requiredFields.push("minimum_quantity");
            if (!minimum_quantity) {
                return res.status(400).json({ message: "minimum_quantity is required when minimum_purchase_requirements is 'Minimum Quantity of Items'." });
            }
        }

        if (minimum_purchase_requirements === "Minimum Purchase Amount" && "minimum_quantity" in req.body) {
            return res.status(400).json({ message: "minimum_quantity should not be provided when minimum_purchase_requirements is 'Minimum Purchase Amount'." });
        }

        if (minimum_purchase_requirements === "Minimum Quantity of Items" && "minimum_purchase_amount" in req.body) {
            return res.status(400).json({ message: "minimum_purchase_amount should not be provided when minimum_purchase_requirements is 'Minimum Quantity of Items'." });
        }

        // Validate Required Fields
        const missingFields = validateFields(req.body, requiredFields);

        if (missingFields) {
            return res.status(400).json({ message: missingFields });
        }

        // Validate Object IDs
        const validationErrors = [];

        const validateCollections = await validateObjectIds(applicable_collections, ProductCategory, "applicable_collections");
        if (validateCollections) {
            validationErrors.push(validateCollections);
        }

        const validateProducts = await validateObjectIds(applicable_products, Product, "applicable_products");
        if (validateProducts) {
            validationErrors.push(validateProducts);
        }

        const validateCustomers = await validateObjectIds(specific_customers, User, "specific_customers");
        if (validateCustomers) {
            validationErrors.push(validateCustomers);
        }

        if (validationErrors.length) {
            return res.status(400).json({ message: validationErrors.join(", ") });
        }

        // Create and Save Product Discount
        const newDiscount = new ProductDiscount({
            discount_category,
            method,
            title,
            code,
            coupon_description,
            discount_type,
            discount_value,
            applies_to,
            applicable_collections,
            applicable_products,
            once_per_order,
            minimum_purchase_requirements,
            minimum_purchase_amount,
            minimum_quantity,
            eligibility,
            specific_customers,
            max_discount_uses,
            limit_per_customer,
            combinations,
            start_date,
            end_date
        });

        await newDiscount.save();

        res.status(201).json({
            message: "Product discount created successfully!",
            data: newDiscount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all product discounts
const getAllProductDiscounts = async (req, res) => {
    try {
        const discounts = await ProductDiscount.find().lean();
            // .populate("applicable_collections applicable_products specific_customers").lean();

        res.status(200).json({
            message: "All product discounts fetched!",
            data: discounts
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get product discount by ID
const getProductDiscountById = async (req, res) => {
    try {
        const discount = await ProductDiscount.findById(req.params.id).lean();
            // .populate("applicable_collections applicable_products specific_customers").lean();

        if (!discount) {
            return res.status(404).json({
                message: "Product discount not found!"
            });
        }

        res.status(200).json({
            message: "Product discount fetched successfully!",
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update product discount by ID (Prevent discount_coupon_status update)
const updateProductDiscountById = async (req, res) => {
    try {
        const { id } = req.params;

        if ("discount_coupon_status" in req.body) {
            return res.status(400).json({
                message: "Cannot update discount_coupon_status from this API"
            });
        }

        const updatedDiscount = await ProductDiscount.findByIdAndUpdate(
            id,
            req.body,
            { new: true }
        );

        if (!updatedDiscount) {
            return res.status(404).json({
                message: "Product discount not found!"
            });
        }

        res.status(200).json({
            message: "Product discount updated successfully!",
            data: updatedDiscount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update discount status (Only discount_coupon_status)
const updateStatusProductDiscountById = async (req, res) => {
    try {
        const { id } = req.params;
        const { discount_coupon_status } = req.body;

        if (!["Active", "Inactive"].includes(discount_coupon_status)) {
            return res.status(400).json({
                message: "Invalid discount_coupon_status value"
            });
        }

        // Find the discount
        const discount = await ProductDiscount.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Product discount not found!"
            });
        }

        // Update Discount Status
        discount.discount_coupon_status = discount_coupon_status;
        await discount.save();

        res.status(200).json({
            message: `Product discount status updated to ${discount_coupon_status} successfully!`,
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete product discount by ID
const deleteProductDiscountById = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the discount before deleting
        const discount = await ProductDiscount.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Product discount not found!"
            });
        }

        // Delete the discount from the database
        await ProductDiscount.findByIdAndDelete(id);

        res.status(200).json({
            message: "Product discount deleted successfully!",
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createProductDiscount,
    getAllProductDiscounts,
    getProductDiscountById,
    updateProductDiscountById,
    updateStatusProductDiscountById,
    deleteProductDiscountById
};
