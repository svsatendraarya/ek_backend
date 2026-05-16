const BuyXgetY = require("../../models/coupons/BuyXgetY");
const User = require("../../models/User");
const Product = require("../../models/Product");
const ProductCategory = require("../../models/ProductCategory");



const modelMap = {
    specific_customers: User,
    buy_products: Product,
    buy_collections: ProductCategory,
    get_products: Product,
    get_collections: ProductCategory
};

// Function to validate referenced IDs dynamically
const validateIDs = async (body) => {
    for (const field in modelMap) {
        const ids = body[field];
        if (!ids?.length) continue;

        const Model = modelMap[field];

        if (field === "buy_collections" || field === "get_collections") {
            const categories = await Model.find().lean();

            const parentIds = categories.map(cat => cat._id.toString());
            const subIds = categories.flatMap(cat =>
                cat.sub_categories.map(sub => sub._id.toString())
            );

            const validIds = new Set([...parentIds, ...subIds]);
            const invalidIds = ids.filter(id => !validIds.has(id.toString()));

            if (invalidIds.length) {
                return `Invalid ${field} ID(s): ${invalidIds.join(", ")} not found`;
            }
            continue; // explicitly continue after handling collections
        }

        const existingItems = await Model.find({ _id: { $in: ids } }).select("_id").lean();
        const foundIds = new Set(existingItems.map(item => item._id.toString()));
        const missingIds = ids.filter(id => !foundIds.has(id.toString()));

        if (missingIds.length) {
            return `Invalid ${field} ID(s): ${missingIds.join(", ")} not found`;
        }
    }
    return null;
};


// Function to validate required fields
const validateFields = (body, requiredFields) => {
    const missingFields = requiredFields.filter(field => {
        const value = body[field];
        if (Array.isArray(value)) {
            return value.length === 0;
        }
        return value === undefined || value === null || value === "";
    });

    return missingFields.length
        ? `Missing required fields: ${missingFields.join(", ")}`
        : null;
};


// Build required fields dynamically for CREATE or UPDATE
const buildRequiredFields = (body) => {
    let requiredFields = [
        "discount_category",
        "method",
        "buy_condition",
        "buy_applies_to",
        "get_quantity",
        "get_applies_to",
        "get_discount_type",
        "max_uses_per_order",
        "max_discount_uses",
        "start_date"
    ];

    if (body.method === "Discount Code") {
        requiredFields.push("code", "eligibility");
        if (body.eligibility === "Specific Customers") {
            requiredFields.push("specific_customers");
        }
    }

    if (body.method === "Automatic Discount") {
        requiredFields.push("title");
    }


    // If buy_condition is "Minimum quantity of items"
    if (body.buy_condition === "Minimum quantity of items") {
        requiredFields.push("buy_quantity");
    }
    // If buy_condition is "Minimum purchase amount"
    if (body.buy_condition === "Minimum purchase amount") {
        requiredFields.push("buy_amount");
    }

    // If buy_applies_to is "Specific Products"
    if (body.buy_applies_to === "Specific Products") {
        requiredFields.push("buy_products");
    }
    // If buy_applies_to is "Specific Collections"
    if (body.buy_applies_to === "Specific Collections") {
        requiredFields.push("buy_collections");
    }

    // If get_applies_to is "Specific Products"
    if (body.get_applies_to === "Specific Products") {
        requiredFields.push("get_products");
    }
    // If get_applies_to is "Specific Collections"
    if (body.get_applies_to === "Specific Collections") {
        requiredFields.push("get_collections");
    }

    // If get_discount_type is "Percentage" or "Fixed"
    if (body.get_discount_type === "Percentage" || body.get_discount_type === "Fixed") {
        requiredFields.push("get_discount_value");
    }

    return requiredFields;
};


// Create BuyXgetY Discount
const createBuyXgetYDiscount = async (req, res) => {
    try {
        const body = req.body;

        // Validate referenced IDs
        const validationMessage = await validateIDs(body);
        if (validationMessage) {
            return res.status(400).json({ message: validationMessage });
        }

        // Validate method-specific fields
        if (body.method === "Discount Code") {
            if ("title" in body) {
                return res.status(400).json({ message: "Title should not be provided when method is 'Discount Code'." });
            }

            const existing = await BuyXgetY.findOne({ code: body.code });
            if (existing) {
                return res.status(400).json({ message: `Discount code '${body.code}' already exists. Please use a different code.` });
            }

            if (body.eligibility === "All Customers" && "specific_customers" in body) {
                return res.status(400).json({ message: "specific_customers should not be provided when eligibility is 'All Customers'." });
            }
        }

        if (body.method === "Automatic Discount") {
            if ("code" in body) {
                return res.status(400).json({ message: "Code should not be provided when method is 'Automatic Discount'." });
            }
        }

        // Validate conditional fields
        if (body.buy_condition === "Minimum quantity of items" && "buy_amount" in body) {
            return res.status(400).json({ message: "buy_amount should not be provided when buy_condition is 'Minimum quantity of items'." });
        }

        if (body.buy_condition === "Minimum purchase amount" && "buy_quantity" in body) {
            return res.status(400).json({ message: "buy_quantity should not be provided when buy_condition is 'Minimum purchase amount'." });
        }

        if (body.buy_applies_to === "Specific Products" && "buy_collections" in body) {
            return res.status(400).json({ message: "buy_collections should not be provided when buy_applies_to is 'Specific Products'." });
        }

        if (body.buy_applies_to === "Specific Collections" && "buy_products" in body) {
            return res.status(400).json({ message: "buy_products should not be provided when buy_applies_to is 'Specific Collections'." });
        }

        if (body.get_applies_to === "Specific Products" && "get_collections" in body) {
            return res.status(400).json({ message: "get_collections should not be provided when get_applies_to is 'Specific Products'." });
        }

        if (body.get_applies_to === "Specific Collections" && "get_products" in body) {
            return res.status(400).json({ message: "get_products should not be provided when get_applies_to is 'Specific Collections'." });
        }

        // Validate required fields
        const requiredFields = buildRequiredFields(body);
        const missingFields = validateFields(body, requiredFields);
        if (missingFields) {
            return res.status(400).json({ message: missingFields });
        }

        // Create and Save Buy X Get Y Discount
        const newDiscount = new BuyXgetY(body);
        await newDiscount.save();

        // Send success response
        res.status(201).json({
            message: "Buy X Get Y discount created successfully!",
            data: newDiscount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// GET ALL BuyXgetY Discounts
const getAllBuyXgetYDiscounts = async (req, res) => {
    try {
        const discounts = await BuyXgetY.find().lean();

        res.status(200).json({
            message: "All Buy X Get Y discounts fetched!",
            data: discounts
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get BuyXgetY Discounts by ID
const getBuyXgetYDiscountById = async (req, res) => {
    try {
        const { id } = req.params;
        const discount = await BuyXgetY.findById(id).lean();

        if (!discount) {
            return res.status(404).json({
                message: "Buy X Get Y discount not found!"
            });
        }

        res.status(200).json({
            message: "Buy X Get Y discount fetched successfully!",
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update BuyXgetY Discount By Id
const updateBuyXgetYDiscountById = async (req, res) => {
    try {
        const { id } = req.params;
        const updateData = req.body;

        // Disallow updating certain fields
        const disallowed = ["discount_category", "method", "discount_coupon_status"];
        const fieldsToUpdate = Object.keys(updateData);
        const disallowedFields = fieldsToUpdate.filter(field => disallowed.includes(field));
        if (disallowedFields.length) {
            return res.status(400).json({
                message: `You cannot update the following field(s): ${disallowedFields.join(", ")}`
            });
        }

        // Find existing discount
        const existingDiscount = await BuyXgetY.findById(id);
        if (!existingDiscount) {
            return res.status(404).json({
                message: "Buy X Get Y discount not found!"
            });
        }

        // Merge updates into existing discount (so we can validate final state)
        for (const key of fieldsToUpdate) {
            existingDiscount[key] = updateData[key];
        }

        // Validate final state
        const requiredFields = buildRequiredFields(existingDiscount);
        const missingFields = validateFields(existingDiscount, requiredFields);
        if (missingFields) {
            return res.status(400).json({ message: missingFields });
        }

        // Save updated discount
        await existingDiscount.save();

        res.status(200).json({
            message: "Buy X Get Y discount updated successfully!",
            data: existingDiscount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Status BuyXgetY Discount By Id
const updateStatusBuyXgetYDiscountById = async (req, res) => {
    try {
        const { id } = req.params;
        const { discount_coupon_status } = req.body;

        if (!["Active", "Inactive"].includes(discount_coupon_status)) {
            return res.status(400).json({
                message: "Invalid discount_coupon_status value"
            });
        }

        const discount = await BuyXgetY.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Buy X Get Y discount not found!"
            });
        }

        discount.discount_coupon_status = discount_coupon_status;
        await discount.save();

        res.status(200).json({
            message: `Buy X Get Y discount status updated to ${discount_coupon_status} successfully!`,
            data: discount
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete BuyXgetY Discount By Id
const deleteBuyXgetYDiscountById = async (req, res) => {
    try {
        const { id } = req.params;

        const discount = await BuyXgetY.findById(id);
        if (!discount) {
            return res.status(404).json({
                message: "Buy X Get Y discount not found!"
            });
        }

        await BuyXgetY.findByIdAndDelete(id);

        res.status(200).json({
            message: "Buy X Get Y discount deleted successfully!",
            data: discount
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createBuyXgetYDiscount,
    getAllBuyXgetYDiscounts,
    getBuyXgetYDiscountById,
    updateBuyXgetYDiscountById,
    updateStatusBuyXgetYDiscountById,
    deleteBuyXgetYDiscountById
};
