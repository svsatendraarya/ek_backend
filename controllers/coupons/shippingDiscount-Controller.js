const ShippingDiscount = require("../../models/coupons/ShippingDiscount");
const User = require("../../models/User");



// Function to validate required fields dynamically
const validateFields = (body, requiredFields) => {
    const missingFields = requiredFields.filter(field => !body[field]);
    return missingFields.length
        ? `Missing required fields: ${missingFields.join(", ")}`
        : null;
};


// Function to validate Object IDs
const validateObjectIds = async (ids, model, modelName) => {
    if (!Array.isArray(ids) || ids.length === 0) return null;
    const validItems = await model.find({ _id: { $in: ids } }).select("_id");
    return validItems.length !== ids.length ? `${modelName} contains invalid IDs` : null;
};


// Create a new Shipping Discount
const createShippingDiscount = async (req, res) => {
    try {
        const {
            discount_category,
            method,
            title,
            code,
            countries,
            selected_countries = [],
            exclude_shipping_rates_above,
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
            "discount_category", "method", "minimum_purchase_requirements", "countries", "start_date"
        ];

        // Validate method-specific fields
        if (method === "Discount Code") {
            requiredFields.push("eligibility", "code");

            if ("title" in req.body) {
                return res.status(400).json({ message: "Title should not be provided when method is 'Discount Code'." });
            }

            // Check if Discount Code already exists
            const existingDiscount = await ShippingDiscount.findOne({ code });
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

        // Validate `countries`
        if (!["All Countries", "Selected Countries"].includes(countries)) {
            return res.status(400).json({ message: "Invalid value for countries. Allowed values: 'All Countries', 'Selected Countries'." });
        }

        if (countries === "Selected Countries") {
            requiredFields.push("selected_countries");
            if (selected_countries.length === 0) {
                return res.status(400).json({ message: "selected_countries is required when countries is 'Selected Countries'." });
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

        const validateCustomers = await validateObjectIds(specific_customers, User, "specific_customers");
        if (validateCustomers) validationErrors.push(validateCustomers);

        if (validationErrors.length) {
            return res.status(400).json({ message: validationErrors.join(", ") });
        }

        // Create and Save Shipping Discount
        const newDiscount = new ShippingDiscount({
            discount_category,
            method,
            title,
            code,
            countries,
            selected_countries,
            exclude_shipping_rates_above,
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
            message: "Shipping discount created successfully!",
            data: newDiscount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all shipping discounts
const getAllShippingDiscounts = async (req, res) => {
    try {
        const discounts = await ShippingDiscount.find().lean();

        res.status(200).json({
            message: "All shipping discounts fetched!",
            data: discounts
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get shipping discount by ID
const getShippingDiscountById = async (req, res) => {
    try {
        const discount = await ShippingDiscount.findById(req.params.id).lean();

        if (!discount) {
            return res.status(404).json({
                message: "Shipping discount not found!"
            });
        }

        res.status(200).json({
            message: "Shipping discount fetched successfully!",
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update shipping discount by ID (Prevent discount_coupon_status update)
const updateShippingDiscountById = async (req, res) => {
    try {
        const { id } = req.params;

        // Define the allowed fields that can be updated
        const allowedFields = [
            "title",
            "code",
            "countries",
            "selected_countries",
            "exclude_shipping_rates_above",
            "minimum_purchase_requirements",
            "minimum_purchase_amount",
            "minimum_quantity",
            "eligibility",
            "specific_customers",
            "max_discount_uses",
            "limit_per_customer",
            "combinations",
            "start_date",
            "end_date"
        ];

        // Get the fields that the client is attempting to update
        const fieldsToUpdate = Object.keys(req.body);

        // Filter out any fields that are not allowed
        const disallowedFields = fieldsToUpdate.filter(field => !allowedFields.includes(field));

        // If there are any disallowed fields, return an error message listing them
        if (disallowedFields.length > 0) {
            return res.status(400).json({
                message: `You cannot update the following field(s): ${disallowedFields.join(", ")}`
            });
        }

        // Proceed with the update if all fields are allowed
        const updatedDiscount = await ShippingDiscount.findByIdAndUpdate(
            id,
            req.body,
            { new: true }
        );

        if (!updatedDiscount) {
            return res.status(404).json({
                message: "Shipping discount not found!"
            });
        }

        res.status(200).json({
            message: "Shipping discount updated successfully!",
            data: updatedDiscount
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update discount status (Only discount_coupon_status)
const updateStatusShippingDiscountById = async (req, res) => {
    try {
        const { id } = req.params;
        const { discount_coupon_status } = req.body;

        if (!["Active", "Inactive"].includes(discount_coupon_status)) {
            return res.status(400).json({
                message: "Invalid discount_coupon_status value"
            });
        }

        // Find the discount
        const discount = await ShippingDiscount.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Shipping discount not found!"
            });
        }

        // Update Discount Status Only
        discount.discount_coupon_status = discount_coupon_status;
        await discount.save();

        res.status(200).json({
            message: `Shipping discount status updated to ${discount_coupon_status} successfully!`,
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete shipping discount by ID
const deleteShippingDiscountById = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the discount before deleting
        const discount = await ShippingDiscount.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Shipping discount not found!"
            });
        }

        // Delete the discount from the database
        await ShippingDiscount.findByIdAndDelete(id);

        res.status(200).json({
            message: "Shipping discount deleted successfully!",
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



module.exports = {
    createShippingDiscount,
    getAllShippingDiscounts,
    getShippingDiscountById,
    updateShippingDiscountById,
    updateStatusShippingDiscountById,
    deleteShippingDiscountById,
};
