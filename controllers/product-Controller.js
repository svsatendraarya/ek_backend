const Product = require("../models/Product");
const ProductAttribute = require("../models/ProductAttribute");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");
const Tax = require("../models/Tax");
const logAction = require("../middlewares/auditLogger")



// Function to check for duplicate attribute names in a variant
const checkDuplicateAttributeNames = async (attributeIds) => {
    const attributes = await ProductAttribute.find({ _id: { $in: attributeIds } });

    const seenAttributes = new Set();
    const duplicateAttributes = [];

    attributes.forEach(attr => {
        const key = `${attr.attribute_name}-${attr.attribute_value}`;

        if (seenAttributes.has(key)) {
            duplicateAttributes.push(`${attr.attribute_name} - ${attr.attribute_value}`);
            return;
        }

        seenAttributes.add(key);
    });

    return {
        isValid: duplicateAttributes.length === 0,
        duplicateAttributes
    };
};


// Create a new product (Handles both Simple and Variable Products)
const createProduct = async (req, res) => {
    try {
        const {
            product_type,
            product_name,
            category_id,
            sub_category_id,
            description,
            sort_description,
            fit_product,
            shipping_rate,
            price,
            compare_price,
            stock_availability,
            sku,
            tax_id,
            product_variants,
            meta_title,
            meta_description,
            meta_keywords,
        } = req.body;        

        if (!product_type || !product_name || !description) {
          return res.status(400).json({
            message:
              "Product type, product name, description are required.",
          });
        }

        const allowedProductTypes = ["Simple Product", "Variable Product"];
        if (!allowedProductTypes.includes(product_type)) {
            return res.status(400).json({
                message: "Invalid product_type. Allowed values: 'Simple Product', 'Variable Product'."
            });
        }

        // Validate tax_id if provided
        if (tax_id) {
            const taxExists = await Tax.findById(tax_id);
            if (!taxExists) {
                return res.status(400).json({ message: "Tax ID not found in the Tax module." });
            }
        }

        // **Prepare Object for Saving**
        const newProductData = {
            product_type,
            product_name,
            category_id,
            sub_category_id: Array.isArray(sub_category_id) ? sub_category_id : sub_category_id ? [sub_category_id] : [],
            description,
            sort_description,
            fit_product,
            sku,
            tax_id,
            shipping_rate,
        };

        // -------- Add Meta & Size Chart Fields --------
        newProductData.meta_title = meta_title || product_name;
        newProductData.meta_description = meta_description || "";
        newProductData.meta_keywords = Array.isArray(meta_keywords)
            ? meta_keywords
            : typeof meta_keywords === "string"
                ? meta_keywords.split(",").map(k => k.trim())
                : [];

        // Upload size_chart_image if file is present
        const sizeChartFile = req.files?.find(file => file.fieldname === "size_chart_image");
        if (sizeChartFile) {
            const uploadedSizeChart = await uploadFile(sizeChartFile, "product");
            newProductData.size_chart_image = uploadedSizeChart;
        }

        // Add optional global fields
        if (req.body.weight) {
            newProductData.weight = parseFloat(req.body.weight);
        }
        
        if (req.body.length || req.body.width || req.body.height) {
            newProductData.dimensions = {
                length: req.body.length ? parseFloat(req.body.length) : undefined,
                width: req.body.width ? parseFloat(req.body.width) : undefined,
                height: req.body.height ? parseFloat(req.body.height) : undefined,
            };
        }

        if (tax_id) {
            const taxExists = await Tax.findById(tax_id);
            if (!taxExists) {
                return res.status(400).json({ message: "Tax ID not found in the Tax module." });
            }
        }
        newProductData.tax_id = tax_id;
        
        
        if (product_type === "Simple Product") {
            newProductData.status = req.body.status || "Active";
        }
        

        // **Handle Image & Gallery Upload for Simple Product**
        if (product_type === "Simple Product") {
            let image = req.body.image; // Default: User-provided URL
            let gallery_image = [];

            // Check if gallery_image is provided as an array or a single URL
            if (req.body.gallery_image) {
                if (Array.isArray(req.body.gallery_image)) {
                    gallery_image = req.body.gallery_image; // Store array of URLs
                } else if (typeof req.body.gallery_image === "string") {
                    gallery_image = [req.body.gallery_image]; // Convert single URL to array
                }
            }

            // Check if image is a file or URL
            const imageFile = req.files?.find(file => file.fieldname === "image");
            if (imageFile) {
                const uploadedImage = await uploadFile(imageFile, "product");
                image = uploadedImage; // AWS S3 URL
            }

            // Handle Gallery Images (Uploaded Files)
            const galleryFiles = req.files?.filter(file => file.fieldname === "gallery_image");
            if (galleryFiles.length > 0) {
                const uploadedGalleryImages = await Promise.all(
                    galleryFiles.map(async (file) => await uploadFile(file, "product"))
                );
                gallery_image = [...gallery_image, ...uploadedGalleryImages]; // Merge user URLs & uploaded images
            }

            Object.assign(newProductData, {
                image,
                gallery_image,
                price,
                compare_price,
                stock_availability
            });
        }

        // **Handle Variants for Variable Product**
        if (product_type === "Variable Product") {
            if (!product_variants || product_variants.length === 0) {
                return res.status(400).json({
                    message: "Product Variants are required for Variable Products."
                });
            }

            const parsedVariants = typeof product_variants === "string" ? JSON.parse(product_variants) : product_variants;

            // Validate tax_id for each variant
            // for (const variant of parsedVariants) {
            //     if (variant.tax_id) {
            //         const taxExists = await Tax.findById(variant.tax_id);
            //         if (!taxExists) {
            //             return res.status(400).json({ message: `Tax ID ${variant.tax_id} not found in the Tax module.` });
            //         }
            //     }
            // }

            // **Duplicate Logic 1:** Check for duplicate `attribute_id` within a single product_variant
            for (const variant of parsedVariants) {
                const uniqueAttributeIds = new Set(variant.attribute_id);
                if (uniqueAttributeIds.size !== variant.attribute_id.length) {
                    // Fetch attribute details
                    const duplicateAttributeId = variant.attribute_id.find(
                        (id, index, arr) => arr.indexOf(id) !== index
                    );
                    const duplicateAttribute = await ProductAttribute.findById(duplicateAttributeId);

                    return res.status(400).json({
                        message: `Duplicate attribute found within a product_variant: ${duplicateAttribute?.attribute_name || "Unknown"} - ${duplicateAttribute?.attribute_value || "Unknown"}`
                    });
                }

                // **Check for Duplicate Attribute Names**
                const { isValid, duplicateAttributes } = await checkDuplicateAttributeNames(variant.attribute_id);
                if (!isValid) {
                    return res.status(400).json({
                        message: `Duplicate attribute names found in a variant: ${duplicateAttributes.join(", ")}`
                    });
                }
            }

            // **Duplicate Logic 2:** Ensure that no two product_variants have the same exact attribute_id set
            const variantSets = new Map();

            for (let i = 0; i < parsedVariants.length; i++) {
                const variant = parsedVariants[i];
                const sortedAttributes = [...variant.attribute_id].sort().join(",");

                if (variantSets.has(sortedAttributes)) {
                    // Fetch attribute details
                    const duplicateIds = sortedAttributes.split(",");
                    const duplicateAttributes = await ProductAttribute.find({ _id: { $in: duplicateIds } });

                    const duplicateDetails = duplicateAttributes.map(attr => `${attr.attribute_name} - ${attr.attribute_value}`);

                    return res.status(400).json({
                        message: `Duplicate product_variants found with identical attributes: ${duplicateDetails.join(", ")}`,
                    });
                }

                // **Handle Image Upload for Each Variant**
        let variantImage = variant.image; // Default: User-provided URL
        let variantGallery = Array.isArray(variant.gallery_image) ? variant.gallery_image : [];

        // Check if variant image is a file or URL
        const variantImageFile = req.files?.find(file => file.fieldname === `product_variants[${i}][image]`);
        if (variantImageFile) {
            const uploadedVariantImage = await uploadFile(variantImageFile, "product");
            variantImage = uploadedVariantImage; // AWS S3 URL
        }

        // **Handle Gallery Images (Uploaded Files)**
        const uploadedVariantGalleryImages = req.files?.filter(file => file.fieldname.startsWith(`product_variants[${i}][gallery_image]`));
        if (uploadedVariantGalleryImages.length > 0) {
            const uploadedGalleryImages = await Promise.all(
                uploadedVariantGalleryImages.map(async (file) => await uploadFile(file, "product"))
            );
            variantGallery = [...variantGallery, ...uploadedGalleryImages]; // Merge user URLs & uploaded images
        }

        variant.image = variantImage;
        variant.gallery_image = variantGallery.length > 0 ? variantGallery : [];


        variantSets.set(sortedAttributes, true);
            }

            newProductData.product_variants = parsedVariants;
        }

        // **Save Product**
        const newProduct = await Product.create(newProductData);

        // **Remove `gallery_image` for Variable Products**
        if (product_type === "Variable Product") {
            await Product.updateOne(
                { _id: newProduct._id },
                { $unset: { gallery_image: "", status: "" } }
            );
        }

        // **Remove `product_variants` for Simple Products**
        if (product_type === "Simple Product") {
            await Product.updateOne(
                { _id: newProduct._id },
                { $unset: { product_variants: "" } }
            );
        }

        // **Fetch Updated Product for Response**
        let formattedProduct = await Product.findById(newProduct._id).lean();

        // **Fix Response Format**
        if (formattedProduct.product_type === "Simple Product") {
            delete formattedProduct.product_variants;
        }
        if (formattedProduct.product_type === "Variable Product") {
            delete formattedProduct.gallery_image;
        }

        // Log the creation of a new product
        await logAction({
            action_type: "CREATE_PRODUCT",
            metadata: {
                product_id: newProduct._id,
                product_name: newProduct.product_name,
                product_type: newProduct.product_type
            }
        });

        res.status(201).json({
            message: `${product_type} created successfully!`,
            data: formattedProduct
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




const duplicateProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const product = await Product.findById(id).lean();

        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        // Prepare a copy of the product
        const duplicatedProductData = {
            ...product,
            _id: undefined, // Let MongoDB generate a new _id
            createdAt: undefined,
            updatedAt: undefined,
        };

        // Update fields based on product type
        if (product.product_type === "Simple Product") {
            duplicatedProductData.status = "Inactive";
        }

        if (product.product_type === "Variable Product") {
            duplicatedProductData.product_variants = product.product_variants.map(variant => ({
                ...variant,
                _id: undefined, // Remove _id so Mongoose can regenerate
                variant_status: "Inactive"
            }));
        }

        const duplicatedProduct = await Product.create(duplicatedProductData);

        // Log the duplication of a product by admin
        await logAction({
            action_type: "DUPLICATE_PRODUCT",
            metadata: {
                original_product_id: product._id,
                new_product_id: duplicatedProduct._id,
                product_name: duplicatedProduct.product_name
            }
        });

        res.status(201).json({
            message: "Product duplicated successfully.",
            data: duplicatedProduct
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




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
            size_chart_image: product.size_chart_image,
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




// Update a product by ID (Only for Simple Product)
const updateProductById = async (req, res) => {
    try {
        const productId = req.params.id;
        const existingProduct = await Product.findById(productId);

        if (!existingProduct) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Convert `req.body` to an object and parse numeric fields
        let updatedData = { ...req.body };

        // Convert numerical fields to proper data types
        ["price", "compare_price", "stock_availability"].forEach(field => {
            if (updatedData[field]) updatedData[field] = parseFloat(updatedData[field]);
        });

        if (updatedData.shipping_rate !== undefined) {
            updatedData.shipping_rate = parseFloat(updatedData.shipping_rate);
        }        

        // Validate tax_id if provided
        if (updatedData.tax_id) {
            const taxExists = await Tax.findById(updatedData.tax_id);
            if (!taxExists) {
                return res.status(400).json({ message: "Tax ID not found in the Tax module." });
            }
        }

        // Parse `sub_category_id` correctly if provided
        if (updatedData.sub_category_id) {
            // Convert the value to an array if it's a string
            updatedData.sub_category_id = Array.isArray(updatedData.sub_category_id)
                ? updatedData.sub_category_id
                : JSON.parse(updatedData.sub_category_id);

            // Ensure `sub_category_id` is always an array
            if (!Array.isArray(updatedData.sub_category_id)) {
                updatedData.sub_category_id = [updatedData.sub_category_id];
            }
        }

        if (updatedData.weight !== undefined) {
            updatedData.weight = parseFloat(updatedData.weight);
        }

        // -------- Update Meta Fields Safely --------
        updatedData.meta_title = updatedData.meta_title || existingProduct.product_name;
        updatedData.meta_description = updatedData.meta_description || "";
        
        updatedData.meta_keywords = Array.isArray(updatedData.meta_keywords)
            ? updatedData.meta_keywords
            : typeof updatedData.meta_keywords === "string"
                ? updatedData.meta_keywords.split(",").map(k => k.trim())
                : [];
        


        const parsedLength = req.body.length ? parseFloat(req.body.length) : undefined;
        const parsedWidth = req.body.width ? parseFloat(req.body.width) : undefined;
        const parsedHeight = req.body.height ? parseFloat(req.body.height) : undefined;

        if (parsedLength || parsedWidth || parsedHeight) {
            updatedData.dimensions = {
                length: parsedLength,
                width: parsedWidth,
                height: parsedHeight,
            };
        }



        // Prevent updating `product_variants` from this API
        if (Object.prototype.hasOwnProperty.call(updatedData, "product_variants")) {
            return res.status(400).json({ message: "Use the dedicated variant API to update product_variants" });
        }

        // Handle Main Image Replacement
        if (req.files?.some(file => file.fieldname === "image")) {
            const imageFile = req.files.find(file => file.fieldname === "image");
            if (imageFile) {
                const uploadedImage = await uploadFile(imageFile, "product");

                if (uploadedImage) {
                    // Delete only if a file is uploaded, not just a new URL set manually
                    // if (
                    //     existingProduct.image &&
                    //     existingProduct.image !== uploadedImage &&
                    //     existingProduct.image.includes(`${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com`)
                    // ) {
                    //     await deleteFile(existingProduct.image);
                    // }

                    updatedData.image = uploadedImage;
                }
            }
        }

        // -------- Handle Size Chart Image Upload --------
        if (req.files?.some(file => file.fieldname === "size_chart_image")) {
            const sizeChartFile = req.files.find(file => file.fieldname === "size_chart_image");
            if (sizeChartFile) {
                const uploadedSizeChart = await uploadFile(sizeChartFile, "product");

                if (uploadedSizeChart) {
                    updatedData.size_chart_image = uploadedSizeChart;
                }
            }
        }


        // Handle Gallery Images (Add New + Keep Old if Retained)
        {
            const existingGallery = existingProduct.gallery_image || [];
            let retainedGallery = [];

            if (req.body["gallery_image[]"]) {
                retainedGallery = Array.isArray(req.body["gallery_image[]"])
                    ? req.body["gallery_image[]"]
                    : [req.body["gallery_image[]"]];
            }

            if (!retainedGallery.length && req.body.gallery_image) {
                retainedGallery = Array.isArray(req.body.gallery_image)
                    ? req.body.gallery_image
                    : [req.body.gallery_image];
            }

            // Delete only removed old gallery items
            const removedGallery = existingGallery.filter(
                (img) => !retainedGallery.includes(img)
            );
            // if (removedGallery.length > 0) {
            //     await Promise.all(
            //         removedGallery.map(async (img) => await deleteFile(img))
            //     );
            // }

            // Upload newly uploaded gallery files
            let newlyUploadedGalleryImages = [];
            if (req.files?.some(file => file.fieldname === "gallery_image")) {
                const galleryFiles = req.files.filter(file => file.fieldname === "gallery_image");
                newlyUploadedGalleryImages = await Promise.all(
                    galleryFiles.map((file) => uploadFile(file, "product"))
                );
            }

            updatedData.gallery_image = [
                ...retainedGallery,
                ...newlyUploadedGalleryImages,
            ];
        }


        // Update the product in the database
        const updatedProduct = await Product.findByIdAndUpdate(productId, updatedData, { new: true });

        if (!updatedProduct) {
            return res.status(500).json({ message: "Product update failed" });
        }

        // Log the update of product details by admin
        await logAction({
            action_type: "UPDATE_PRODUCT",
            metadata: {
                product_id: updatedProduct._id,
                product_name: updatedProduct.product_name
            }
        });

        res.status(200).json({
            message: "Product updated successfully!",
            data: updatedProduct,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete a product by ID
const deleteProductById = async (req, res) => {
    try {
        const productId = req.params.id;

        // Retrieve product data to get the image URLs
        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ 
                message: "Product not found"
            });
        }

        // // **Delete Simple Product Images from AWS S3**
        // if (product.product_type === "Simple Product") {
        //     if (product.image) {
        //         await deleteFile(product.image);
        //     }

        //     // Remove the product gallery images from database & AWS S3 if they exist
        //     if (product.gallery_image && product.gallery_image.length > 0) {
        //         await Promise.all(product.gallery_image.map(async (galleryImg) => {
        //             await deleteFile(galleryImg);
        //         }));
        //     }
        // }

        // // **Delete Variable Product Variants' Images from AWS S3**
        // if (product.product_type === "Variable Product" && product.product_variants.length > 0) {
        //     await Promise.all(product.product_variants.map(async (variant) => {
        //         if (variant.image) {
        //             await deleteFile(variant.image);
        //         }

        //         if (variant.gallery_image && variant.gallery_image.length > 0) {
        //             await Promise.all(variant.gallery_image.map(async (galleryImg) => {
        //                 await deleteFile(galleryImg);
        //             }));
        //         }
        //     }));
        // }

        // **Delete the product from the database**
        const deletedProduct = await Product.findByIdAndDelete(productId);
        if (!deletedProduct) {
            return res.status(404).json({
                message: "Cannot find product",
            });
        }

        // Log the deletion of a product by admin
        await logAction({
            action_type: "DELETE_PRODUCT",
            metadata: {
                product_id: deletedProduct._id,
                product_name: deletedProduct.product_name
            }
        });

        res.status(200).json({
            message: "Product deleted successfully",
            data: deletedProduct,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Add Product Variant (Only for Variable Products)
const addProductVariant = async (req, res) => {
    try {
        const { product_id, variants } = req.body;

        // if (!product_id || (!Array.isArray(variants) && typeof variants !== "object")) {
        //     return res.status(400).json({
        //         message: "Product ID and at least one variant are required."
        //     });
        // }

        if (!product_id) {
            return res.status(400).json({
                message: "Product ID is required.",
            });
        }


        const product = await Product.findById(product_id);
        if (!product) return res.status(404).json({ message: "Product not found." });

        if (product.product_type !== "Variable Product") {
            return res.status(400).json({
                message: "Product Attributes can only be added to Variable Products."
            });
        }

        const variantsArray = Array.isArray(variants) ? variants : [variants];

        for (let i = 0; i < variantsArray.length; i++) {
            const {
                attribute_id,
                price,
                compare_price,
                variant_stock_availability,
                sku,
                tax_id
            } = variantsArray[i];

            if (!attribute_id || !price || !compare_price || !variant_stock_availability || !sku) {
                return res.status(400).json({ message: `Missing required fields in variant at index ${i}` });
            }

            // Duplicate attribute ID check within variant
            const uniqueAttributeIds = new Set(attribute_id);
            if (uniqueAttributeIds.size !== attribute_id.length) {
                return res.status(400).json({ message: `Duplicate attributes found in variant at index ${i}` });
            }

            // Duplicate variant check across product
            const newAttrSet = [...attribute_id].sort().join(",");
            const isDuplicate = product.product_variants.some(existing =>
                [...existing.attribute_id].sort().join(",") === newAttrSet
            );
            if (isDuplicate) {
                return res.status(400).json({ message: `Duplicate product_variant already exists at index ${i}` });
            }
            

            // Image handling
            let image = variantsArray[i].image;
            let gallery_image = Array.isArray(variantsArray[i].gallery_image) ? variantsArray[i].gallery_image : [];

            const imageFile = req.files?.find(file => file.fieldname === `variants[${i}][image]`);
            if (imageFile) image = await uploadFile(imageFile, "product");

            const galleryFiles = req.files?.filter(file => file.fieldname.startsWith(`variants[${i}][gallery_image]`));
            if (galleryFiles.length > 0) {
                const uploadedImages = await Promise.all(galleryFiles.map(f => uploadFile(f, "product")));
                gallery_image = [...gallery_image, ...uploadedImages];
            }

            // Add to product
            product.product_variants.push({
                attribute_id,
                price,
                compare_price,
                variant_stock_availability,
                sku,
                image,
                gallery_image,
            });
        }

        await product.save();
        await Product.findByIdAndUpdate(product_id, { $unset: { gallery_image: "" } });

        // Log the addition of product variant(s)
        await logAction({
            action_type: "ADD_PRODUCT_VARIANT",
            metadata: {
                product_id: product._id,
                product_name: product.product_name,
                variants_added: variantsArray.length
            }
        });

        res.status(201).json({
            message: "Product variant(s) added successfully.",
            data: await Product.findById(product_id).populate("product_variants.attribute_id")
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// **Remove Product Variant (Only for Variable Products)**
const removeProductVariant = async (req, res) => {
    try {
        const { variant_id } = req.body; // Accept variant_id instead of attribute_id
        const { product_id } = req.params;

        if (!product_id || !variant_id) {
            return res.status(400).json({
                message: "Product ID and Variant ID are required."
            });
        }

        const product = await Product.findById(product_id);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        if (product.product_type !== "Variable Product") {
            return res.status(400).json({
                message: "Variants can only be removed from Variable Products."
            });
        }

        let removedVariant = product.product_variants.find(variant => variant._id.toString() === variant_id);

        if (!removedVariant) {
            return res.status(404).json({
                message: "Variant not found in this product."
            });
        }

        // // **Delete AWS S3 Images of Removed Variant**
        // if (removedVariant.image) {
        //     await deleteFile(removedVariant.image);
        // }

        // if (removedVariant.gallery_image && removedVariant.gallery_image.length > 0) {
        //     await Promise.all(removedVariant.gallery_image.map(async (galleryImg) => {
        //         await deleteFile(galleryImg);
        //     }));
        // }

        // **Remove the variant using MongoDB `$pull`**
        await Product.findByIdAndUpdate(
            product_id,
            { $pull: { product_variants: { _id: variant_id } } },
            { new: true }
        );

        // **Ensure `gallery_image` field does NOT reappear in the main product document**
        await Product.findByIdAndUpdate(product_id, { $unset: { gallery_image: "" } });

        // Log the removal of a product variant
        await logAction({
            action_type: "REMOVE_PRODUCT_VARIANT",
            metadata: {
                product_id: product._id,
                product_name: product.product_name,
                variant_id: variant_id
            }
        });

        res.status(200).json({
            message: "Product variant removed successfully.",
            data: await Product.findById(product_id).populate("product_variants.attribute_id"),
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update a specific product variant
const updateProductVariant = async (req, res) => {
    try {
        const { product_id, variant_id } = req.params;
        const { price, compare_price, variant_status, variant_stock_availability, sku, product_name, description, category_id, sub_category_id, tax_id } = req.body;

        // Fetch product & validate
        const product = await Product.findById(product_id);
        if (!product) return res.status(404).json({ message: "Product not found." });

        if (product.product_type !== "Variable Product") {
            return res.status(400).json({
                message: "Only Variable Products have variants."
            });
        }

        // Find the variant inside product_variants array
        const variantIndex = product.product_variants.findIndex(v => v._id.toString() === variant_id);
        if (variantIndex === -1) {
            return res.status(404).json({
                message: "Variant not found in this product."
            });
        }

        let updatedVariant = product.product_variants[variantIndex];

        // Validate tax_id if provided
        if (tax_id) {
            const taxExists = await Tax.findById(tax_id);
            if (!taxExists) {
                return res.status(400).json({ message: "Tax ID not found in the Tax module." });
            }
            product.tax_id = tax_id;
        }
        

        // Update attribute_id[] if provided with duplicate name check
        if (req.body["attribute_id[]"] || req.body["attribute_id"]) {
            let rawAttributeIds = req.body["attribute_id[]"] || req.body["attribute_id"];
            if (!rawAttributeIds && typeof req.body === "object") {
              // Try to find any keys that match 'attribute_id' manually
              rawAttributeIds = Object.keys(req.body)
                .filter((key) => key.includes("attribute_id"))
                .flatMap((key) => req.body[key]);
            }
            rawAttributeIds = Array.isArray(rawAttributeIds) ? rawAttributeIds : [rawAttributeIds];

            const attributeIds = Array.isArray(rawAttributeIds) ? rawAttributeIds : [rawAttributeIds];

            // Check for duplicate attribute IDs
            const uniqueIds = new Set(attributeIds);
            if (uniqueIds.size !== attributeIds.length) {
                return res.status(400).json({ message: "Duplicate attribute IDs found in this variant." });
            }

            // Check for duplicate attribute names
            const attributes = await ProductAttribute.find({ _id: { $in: attributeIds } });
            const attributeSet = new Set();
            const duplicates = [];

            attributes.forEach(attr => {
                const key = `${attr.attribute_name}-${attr.attribute_value}`;

                if (attributeSet.has(key)) {
                    duplicates.push(`${attr.attribute_name} - ${attr.attribute_value}`);
                    return;
                }

                attributeSet.add(key);
            });

            if (duplicates.length) {
                return res.status(400).json({
                    message: `Duplicate attribute names found: ${duplicates.join(", ")}`
                });
            }

            updatedVariant.attribute_id = attributeIds;
        }

        // Update Product-Level Fields
        if (product_name) {
            product.product_name = product_name;
        }
        if (description) {
            product.description = description;
        }
        if (category_id) {
            product.category_id = Array.isArray(category_id) ? category_id : [category_id];
        }
        
        // Ensure sub_category_id is handled correctly
        if (sub_category_id) {
            product.sub_category_id = Array.isArray(sub_category_id)
                ? sub_category_id
                : JSON.parse(sub_category_id);

            if (!Array.isArray(product.sub_category_id)) {
                product.sub_category_id = [product.sub_category_id];
            }
        }

        if (req.body.sort_description !== undefined) {
            product.sort_description = req.body.sort_description;
        }
        if (req.body.fit_product !== undefined) {
            product.fit_product = req.body.fit_product;
        }
        if (req.body.shipping_rate !== undefined) {
            product.shipping_rate = parseFloat(req.body.shipping_rate);
        }
        if (req.body.weight !== undefined) {
            product.weight = parseFloat(req.body.weight);
        }

        // -------- Update Meta Fields for Product --------
        product.meta_title = req.body.meta_title || product.product_name;
        product.meta_description = req.body.meta_description || "";

        product.meta_keywords = Array.isArray(req.body.meta_keywords)
            ? req.body.meta_keywords
            : typeof req.body.meta_keywords === "string"
                ? req.body.meta_keywords.split(",").map(k => k.trim())
                : [];

        
        const parsedLength = req.body.length ? parseFloat(req.body.length) : undefined;
        const parsedWidth = req.body.width ? parseFloat(req.body.width) : undefined;
        const parsedHeight = req.body.height ? parseFloat(req.body.height) : undefined;
        
        if (parsedLength !== undefined || parsedWidth !== undefined || parsedHeight !== undefined) {
            product.dimensions = {
                length: parsedLength,
                width: parsedWidth,
                height: parsedHeight,
            };
        }


        // Update Variant Fields Directly
        if (price !== undefined) {
            updatedVariant.price = parseFloat(price);
        }
        if (compare_price !== undefined) {
            updatedVariant.compare_price = parseFloat(compare_price);
        }
        if (variant_stock_availability !== undefined) {
            updatedVariant.variant_stock_availability = parseInt(variant_stock_availability);
        }
        if (variant_status) {
            updatedVariant.variant_status = variant_status;
        }
        if (sku) {
            updatedVariant.sku = sku;
        }


        // **Handle Image Upload (Only if a new image is provided)**
        // Main Image Replace
        if (req.files?.some((file) => file.fieldname === "image")) {
            const imageFile = req.files.find(
                (file) => file.fieldname === "image"
            );
            if (imageFile) {
                const uploadedImage = await uploadFile(imageFile, "product");

                if (uploadedImage) {
                // Only delete old image if it's different and from S3
                // if (
                //     updatedVariant.image &&
                //     updatedVariant.image !== uploadedImage &&
                //     updatedVariant.image.includes(
                //     `${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com`
                //     )
                // ) {
                //     await deleteFile(updatedVariant.image);
                // }

                updatedVariant.image = uploadedImage;
                }
            }
        }

        // -------- Handle Size Chart Image Upload --------
        if (req.files?.some(file => file.fieldname === "size_chart_image")) {
            const sizeChartFile = req.files.find(file => file.fieldname === "size_chart_image");
            if (sizeChartFile) {
                const uploadedSizeChart = await uploadFile(sizeChartFile, "product");

                if (uploadedSizeChart) {
                    product.size_chart_image = uploadedSizeChart;
                }
            }
        }


        // **Handle Gallery Image Upload (Only if new images are provided)**
        const applyToAllVariants = req.body.applyToAllVariants === "true"; // or boolean directly if frontend sends true/false

        if (req.files || req.body.gallery_image || req.body["gallery_image[]"]) {
            // 1. Parse retained URLs
            let retainedGallery = [];

            if (req.body["gallery_image[]"]) {
                retainedGallery = Array.isArray(req.body["gallery_image[]"])
                ? req.body["gallery_image[]"]
                : [req.body["gallery_image[]"]];
            }

            if (req.body.gallery_image) {
                if (Array.isArray(req.body.gallery_image)) {
                retainedGallery.push(...req.body.gallery_image);
                } else if (typeof req.body.gallery_image === "string") {
                retainedGallery.push(req.body.gallery_image);
                }
            }

            // 2. Upload new files
            let newlyUploadedGalleryImages = [];
            if (req.files?.length > 0) {
                const galleryFiles = req.files.filter(
                (file) => file.fieldname === "gallery_image"
                );
                newlyUploadedGalleryImages = await Promise.all(
                galleryFiles.map((file) => uploadFile(file, "product"))
                );
            }

            // 3. Final merged image list (no duplicates)
            const finalGallery = [
                ...new Set([...retainedGallery, ...newlyUploadedGalleryImages]),
            ];

            if (applyToAllVariants) {
                // Apply to all variants only if explicitly selected
                product.product_variants.forEach((variant) => {
                variant.gallery_image = finalGallery;
                });
            } else {
                // Only apply to the current variant, leave others untouched
                updatedVariant.gallery_image = finalGallery;
            }
        }

        

        // Save the updated product with the modified variant
        await product.save();

        // Log the update of a product variant
        await logAction({
            action_type: "UPDATE_PRODUCT_VARIANT",
            metadata: {
                product_id: product._id,
                product_name: product.product_name,
                variant_id: variant_id
            }
        });

        res.status(200).json({
            message: "Product variant updated successfully!",
            data: {
                product_name: product.product_name,
                description: product.description,
                category_id: product.category_id,
                sub_category_id: product.sub_category_id,
                variant: updatedVariant
            }
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createProduct,
    duplicateProduct,
    getFilterProductsByCategories,
    getAllProducts,
    getProductById,
    updateProductById,
    deleteProductById,
    removeProductVariant,
    addProductVariant,
    updateProductVariant
};