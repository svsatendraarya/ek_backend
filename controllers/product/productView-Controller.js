// controllers/product/productView-Controller.js

const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Product = require("../../models/Product");
const UserSetting = require("../../models/settings/UserSetting");
const ProductCategory = require("../../models/ProductCategory");

// Filter Products by Categories (parent / sub category and Both)
const getFilterProductsByCategories = async (req, res) => {
    try {
        const { categoryId, subCategoryId } = req.query;

        let filter = {};
        if (categoryId) filter.category_id = categoryId;
        if (subCategoryId) filter.sub_category_id = subCategoryId;

        const products = await Product.find(filter)
            .populate("product_variants.attribute_id")
            .populate("category_id", "_id category_name category_image sub_categories")
            .populate("tax_id", "_id tax_name percent_of_tax")
            .populate("tax_id", "_id tax_name percent_of_tax")
            .lean();

        // Use same formatting logic as getAllProducts
        const formattedProducts = products.map(product => {
            let formatted = {
                _id: product._id,
                product_type: product.product_type,
                product_name: product.product_name,
                product_visibility: product.product_visibility,
                description: product.description,
                categories: product.category_id?.map(({ _id, category_name, category_image }) => ({ _id, category_name, category_image })) || [],
                sub_categories: [],
                sort_description: product.sort_description,
                fit_product: product.fit_product,
                price: product.price,
                compare_price: product.compare_price,
                sku: product.sku,
                stock_availability: product.stock_availability,
                image: product.image,
                gallery_image: product.gallery_image,
                status: product.status,
                tax: product.tax_id,
                weight: product.weight,
                dimensions: product.dimensions,
                shipping_rate: product.shipping_rate,
                meta_title: product.meta_title,
                meta_description: product.meta_description,
                meta_keywords: product.meta_keywords || [],
                size_chart_image: product.size_chart_image,
                reorder_stock: product.reorder_stock,
                returnable: product.returnable,
                exchangeable: product.exchangeable,
                hsn_code: product.hsn_code,
            };

            if (
                Array.isArray(product.sub_category_id) &&
                Array.isArray(product.category_id)
            ) {
                let allSubCategories = [];
                product.category_id.forEach(cat => {
                    if (Array.isArray(cat.sub_categories)) {
                    allSubCategories.push(...cat.sub_categories);
                    }
                });

                formatted.sub_categories = product.sub_category_id.map(subId => {
                    const match = allSubCategories.find(sub => sub._id.toString() === subId.toString());
                    return match ? {
                    _id: match._id,
                    sub_category_name: match.sub_category_name,
                    sub_category_image: match.sub_category_image,
                    } : null;
                }).filter(Boolean);
            }


            if (product.product_type === "Simple Product") {
                formatted.created_at = product.createdAt;
                formatted.updated_at = product.updatedAt;
                delete formatted.product_variants;
            }

            if (product.product_type === "Variable Product") {
                delete formatted.gallery_image;
                if (product.product_variants?.length) {
                    formatted.product_variants = product.product_variants.map(variant => ({
                        _id: variant._id,
                        attributes: variant.attribute_id?.map(({ _id, attribute_name, attribute_value, attribute_image }) =>
                            ({ _id, attribute_name, attribute_value, attribute_image })) || [],
                        price: variant.price,
                        compare_price: variant.compare_price,
                        variant_status: variant.variant_status,
                        variant_stock_availability: variant.variant_stock_availability,
                        sku: variant.sku,
                        image: variant.image,
                        gallery_image: variant.gallery_image,
                        // weight: variant.weight,
                        // dimensions: variant.dimensions,
                        created_at: product.createdAt,
                        updated_at: product.updatedAt
                    }));
                }
            }

            return formatted;
        });

        res.status(200).json({
            message: "Filtered products fetched successfully!",
            data: formattedProducts
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all products
const getAllProducts = async (req, res) => {
    try {
        const products = await Product.find()
            .populate("product_variants.attribute_id")
            .populate("category_id", "_id category_name category_image sub_categories")
            .populate("tax_id", "_id tax_name percent_of_tax")
            .populate("tax_id", "_id tax_name percent_of_tax")
            .lean(); 

        // Format the response
        const formattedProducts = products.map(product => {
            let finalFormattedProduct = {
                _id: product._id,
                product_type: product.product_type,
                product_name: product.product_name,
                product_visibility: product.product_visibility,
                description: product.description,
                categories: product.category_id?.map(({ _id, category_name, category_image }) => ({ _id, category_name, category_image })) || [],
                sub_categories: [],
                sort_description: product.sort_description,
                fit_product: product.fit_product,
                price: product.price,
                compare_price: product.compare_price,
                sku: product.sku,
                stock_availability: product.stock_availability,
                image: product.image,
                gallery_image: product.gallery_image,
                status: product.status,
                tax: product.tax_id,
                weight: product.weight,
                dimensions: product.dimensions,
                shipping_rate: product.shipping_rate,
                meta_title: product.meta_title,
                meta_description: product.meta_description,
                meta_keywords: product.meta_keywords || [],
                returnable: product.returnable,
                exchangeable: product.exchangeable,
                hsn_code: product.hsn_code,
                size_chart_image: product.size_chart_image,
                reorder_stock: product.reorder_stock,
            };

            // Sub-category mapping
            if (
                Array.isArray(product.sub_category_id) &&
                Array.isArray(product.category_id)
            ) {
                let allSubCategories = [];
                product.category_id.forEach(cat => {
                    if (Array.isArray(cat.sub_categories)) {
                        allSubCategories.push(...cat.sub_categories);
                    }
                });

                finalFormattedProduct.sub_categories = product.sub_category_id.map(subId => {
                    const matched = allSubCategories.find(sub => sub._id.toString() === subId.toString());
                    return matched ? {
                        _id: matched._id,
                        sub_category_name: matched.sub_category_name,
                        sub_category_image: matched.sub_category_image,
                    } : null;
                }).filter(Boolean);
            }


            // **Simple Product: Show `created_at` & `updated_at`**
            if (finalFormattedProduct.product_type === "Simple Product") {
                finalFormattedProduct.created_at = product.createdAt;
                finalFormattedProduct.updated_at = product.updatedAt;
                delete finalFormattedProduct.product_variants; // Remove variants for Simple Products
            }

            // **Variable Product: Remove `gallery_image` & add timestamps at variant level**
            if (finalFormattedProduct.product_type === "Variable Product") {
                delete finalFormattedProduct.gallery_image;

                if (product.product_variants?.length) {
                    finalFormattedProduct.product_variants = product.product_variants.map(variant => ({
                        _id: variant._id,
                        attributes: variant.attribute_id?.map(({ _id, attribute_name, attribute_value, attribute_image }) => 
                            ({ _id, attribute_name, attribute_value, attribute_image })) || [],
                        price: variant.price,
                        compare_price: variant.compare_price,
                        variant_status: variant.variant_status,
                        variant_stock_availability: variant.variant_stock_availability,
                        sku: variant.sku,
                        image: variant.image,
                        gallery_image: variant.gallery_image,
                        // weight: variant.weight,
                        // dimensions: variant.dimensions,
                        created_at: product.createdAt,
                        updated_at: product.updatedAt
                    }));
                }
            }

            return finalFormattedProduct;
        });

        res.status(200).json({
            message: "All Products fetched successfully!",
            data: formattedProducts
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get a single product
const getProductById = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id)
            .populate("product_variants.attribute_id")
            .populate("category_id", "_id category_name category_image sub_categories")
            .populate("tax_id", "_id tax_name percent_of_tax")
            .lean();

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        const isSimple = product.product_type === "Simple Product";
        const isVariable = product.product_type === "Variable Product";

        const formattedProduct = {
            _id: product._id,
            product_type: product.product_type,
            product_name: product.product_name,
            product_visibility: product.product_visibility,
            description: product.description,
            sort_description: product.sort_description,
            fit_product: product.fit_product,
            price: product.price,
            compare_price: product.compare_price,
            sku: product.sku,
            stock_availability: product.stock_availability,
            image: product.image,
            gallery_image: isSimple ? product.gallery_image : undefined,
            status: product.status,
            tax: product.tax_id,
            weight: product.weight,
            dimensions: product.dimensions,
            shipping_rate: product.shipping_rate,
            categories: (product.category_id || []).map(({ _id, category_name, category_image }) => ({
                _id,
                category_name,
                category_image,
            })),
            sub_categories: [],
            meta_title: product.meta_title,
            meta_description: product.meta_description,
            meta_keywords: product.meta_keywords || [],
            returnable: product.returnable,
            exchangeable: product.exchangeable,
            hsn_code: product.hsn_code,
            size_chart_image: product.size_chart_image,
            reorder_stock: product.reorder_stock,
        };

        // Sub-category mapping (from parent category)
        if (Array.isArray(product.sub_category_id) && product.sub_category_id.length > 0) {
            let allSubCategories = [];
            (product.category_id || []).forEach(cat => {
                if (Array.isArray(cat.sub_categories)) {
                    allSubCategories.push(...cat.sub_categories);
                }
            });

            formattedProduct.sub_categories = product.sub_category_id.map(subId => {
                const matched = allSubCategories.find(sub => sub._id.toString() === subId.toString());
                return matched ? {
                    _id: matched._id,
                    sub_category_name: matched.sub_category_name,
                    sub_category_image: matched.sub_category_image,
                } : null;
            }).filter(Boolean);
        }

        // Add timestamps for Simple Product
        if (isSimple) {
            formattedProduct.created_at = product.createdAt;
            formattedProduct.updated_at = product.updatedAt;
        }

        // Add variant details for Variable Product
        if (isVariable && product.product_variants?.length) {
            formattedProduct.product_variants = product.product_variants.map(variant => ({
                _id: variant._id,
                attributes: (variant.attribute_id || []).map(({ _id, attribute_name, attribute_value, attribute_image }) => ({
                    _id,
                    attribute_name,
                    attribute_value,
                    attribute_image,
                })),
                price: variant.price,
                compare_price: variant.compare_price,
                variant_status: variant.variant_status,
                variant_stock_availability: variant.variant_stock_availability,
                sku: variant.sku,
                image: variant.image,
                gallery_image: variant.gallery_image,
                // weight: variant.weight,
                // dimensions: variant.dimensions,
                created_at: product.createdAt,
                updated_at: product.updatedAt
            }));
        }

        res.status(200).json({
            message: "Product fetched successfully!",
            data: formattedProduct
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get Top Selling Products
const getTopSellingProducts = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;

        const topProducts = await OrderItem.aggregate([
            {
                $group: {
                    _id: "$product_id",
                    totalSold: { $sum: "$quantity" }
                }
            },
            { $sort: { totalSold: -1 } },
            { $limit: limit },
            {
                $lookup: {
                    from: "products",
                    localField: "_id",
                    foreignField: "_id",
                    as: "product"
                }
            },
            { $unwind: "$product" },
            {
                $addFields: {
                    isVariable: { $eq: ["$product.product_type", "Variable Product"] }
                }
            },
            {
                $project: {
                    _id: "$product._id",
                    product_name: "$product.product_name",
                    product_type: "$product.product_type",
                    totalSold: 1,
                    product_visibility: "$product.product_visibility",

                    // Prices
                    price: {
                        $cond: [
                            { $eq: ["$product.product_type", "Simple Product"] },
                            "$product.price",
                            { $arrayElemAt: ["$product.product_variants.price", 0] }
                        ]
                    },
                    compare_price: {
                        $cond: [
                            { $eq: ["$product.product_type", "Simple Product"] },
                            "$product.compare_price",
                            { $arrayElemAt: ["$product.product_variants.compare_price", 0] }
                        ]
                    },

                    // Image
                    image: {
                        $cond: [
                            { $eq: ["$product.product_type", "Simple Product"] },
                            "$product.image",
                            { $arrayElemAt: ["$product.product_variants.image", 0] }
                        ]
                    },

                    // Stock
                    stock: {
                        $cond: [
                            { $eq: ["$product.product_type", "Simple Product"] },
                            "$product.stock_availability",
                            { $sum: "$product.product_variants.variant_stock_availability" }
                        ]
                    },

                    // Status (for Simple or Variable)
                    status: {
                        $cond: [
                            { $eq: ["$product.product_type", "Simple Product"] },
                            "$product.status",
                            {
                                $map: {
                                    input: "$product.product_variants",
                                    as: "variant",
                                    in: "$$variant.variant_status"
                                }
                            }
                        ]
                    }
                }
            }
        ]);

        res.status(200).json({
            message: "Top selling products fetched successfully",
            data: topProducts
        });

    } catch (error) {
        console.error("Top Selling Products Error:", error);
        res.status(500).json({ message: error.message });
    }
};



// Get Products Fast, filtered, paginated list (Home/Carousels)
const getProductsLite = async (req, res) => {
    try {
        let {
            category,
            categoryId,
            subCategoryId,
            limit = 20,
            page = 1,
            visibleOnly = "true",
            fields,
            sort = "createdAt:desc",
            all = "false",
        } = req.query;

        limit = Math.min(parseInt(limit) || 20, 60);
        page = Math.max(parseInt(page) || 1, 1);

        // Resolve categoryId from category name (case-insensitive)
        if (!categoryId && category) {
            const cat = await ProductCategory
                .findOne({ category_name: new RegExp(`^${category}$`, "i") })
                .select("_id")
                .lean();
            if (cat && cat._id) {
                categoryId = String(cat._id);
            }
        }

        // Build match object without ternary/else
        const match = { $or: [] };
        if (visibleOnly !== "false") {
            match.product_visibility = "Visible";
        }
        if (categoryId) {
            match.category_id = categoryId;
        }
        if (subCategoryId) {
            match.sub_category_id = subCategoryId;
        }
        match.$or.push(
            { product_type: "Simple Product", status: "Active", price: { $gt: 0 } }
        );
        match.$or.push(
            { product_type: "Variable Product", "product_variants.variant_status": "Active" }
        );

        // Sort stage
        let sortStage = { createdAt: -1 };
        if (typeof sort === "string" && sort.indexOf(":") > -1) {
            const parts = sort.split(":");
            const k = parts[0];
            const dirStr = parts[1];
            let dirNum = -1;
            if (typeof dirStr === "string" && dirStr.toLowerCase() === "asc") {
                dirNum = 1;
            }
            sortStage = {};
            sortStage[k] = dirNum;
        }

        // Projection (minimal); can be overridden by fields
        let select = {
            _id: 1,
            product_type: 1,
            product_name: 1,
            product_visibility: 1,
            status: 1,
            price: 1,
            compare_price: 1,
            image: 1,
            gallery_image: 1,
            product_variants: 1,
            category_id: 1,
            createdAt: 1,
            updatedAt: 1,
        };

        if (fields) {
            const list = String(fields).split(",");
            select = {};
            for (let i = 0; i < list.length; i++) {
                const key = list[i].trim();
                if (key) {
                    select[key] = 1;
                }
            }
            select._id = 1;
            select.product_type = 1;
            select.product_name = 1;
            select.category_id = 1;
            select.createdAt = 1;
            select.updatedAt = 1;
        }

        const total = await Product.countDocuments(match);

        let query = Product.find(match)
            .select(select)
            .sort(sortStage)
            .populate("category_id", "_id category_name category_image");

        if (all !== "true") {
            query = query.skip((page - 1) * limit).limit(limit);
        }

        const docs = await query.lean();

        const data = [];
        for (let i = 0; i < (docs || []).length; i++) {
            const product = docs[i];
            const isSimple = product.product_type === "Simple Product";
            const isVariable = product.product_type === "Variable Product";

            let categories = [];
            if (Array.isArray(product.category_id)) {
                categories = product.category_id.map(({ _id, category_name, category_image }) => ({
                    _id, category_name, category_image
                }));
            }

            const base = {
                _id: product._id,
                product_type: product.product_type,
                product_name: product.product_name,
                product_visibility: product.product_visibility,
                categories: categories,
                created_at: product.createdAt,
                updated_at: product.updatedAt,
            };

            if (isSimple) {
                base.status = product.status;
                base.price = product.price;
                base.compare_price = product.compare_price;
                base.image = product.image;
                base.gallery_image = product.gallery_image;
            }

            if (isVariable) {
                let variants = [];
                if (Array.isArray(product.product_variants)) {
                    variants = product.product_variants;
                }
                base.product_variants = variants
                    .filter(v => v && v.variant_status === "Active")
                    .map(v => ({
                        _id: v._id,
                        price: v.price,
                        compare_price: v.compare_price,
                        variant_status: v.variant_status,
                        variant_stock_availability: v.variant_stock_availability,
                        image: v.image,
                    }));
                if (base.gallery_image !== undefined) {
                    delete base.gallery_image;
                }
            }

            data.push(base);
        }

        let pages = Math.ceil(total / limit);
        if (pages < 1) {
            pages = 1;
        }

        let hasMore = (page * limit) < total;
        if (all === "true") {
            pages = 1;
            hasMore = false;
        }

        let nextPage = null;
        if (hasMore) {
            nextPage = page + 1;
        }

        res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=60");

        res.status(200).json({
            message: "Products fetched successfully",
            total: total,
            page: (all === "true") ? 1 : page,
            limit: (all === "true") ? total : limit,
            pages: pages,
            hasMore: hasMore,
            nextPage: nextPage,
            data: data
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



module.exports = {
    getFilterProductsByCategories,
    getAllProducts,
    getProductById,
    getTopSellingProducts,
    getProductsLite,
};

