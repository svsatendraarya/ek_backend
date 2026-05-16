const Blog = require("../models/Blog");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");
const { generateUniqueSlug } = require("../middlewares/slugGenerator");



// Create a new blog
const createBlog = async (req, res) => {
    try {
        const {
            blog_title,
            description,
            tags,
            meta_title,
            meta_description,
            meta_keywords,
            related_products,
        } = req.body;

        // Validate required fields
        if (!blog_title) {
            return res.status(400).json({ message: "Blog title is required" });
        }

        // Upload blog image if provided
        let uploadedImage = null;
        const imageFile = req.files?.find(f => f.fieldname === "image");
        if (imageFile) {
            const uploaded = await uploadFile(imageFile, "blogs", false);
            if (!uploaded.error) {
                uploadedImage = uploaded;
            }
        }

        // Generate unique slug
        const slug = await generateUniqueSlug(blog_title);

        // Save the blog
        const newBlog = new Blog({
            blog_title,
            description,
            tags: tags ? tags.split(",") : [],
            meta_title,
            meta_description,
            meta_keywords: meta_keywords ? meta_keywords.split(",") : [],
            image: uploadedImage,
            slug,
            related_products: related_products ? related_products.split(",") : [],
        });

        await newBlog.save();

        res.status(201).json({
            message: "Blog created successfully",
            data: newBlog,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all blogs
const getAllBlogs = async (req, res) => {
    try {
        // Fetch all blogs
        const blogs = await Blog.find().sort({ createdAt: -1 });

        res.status(200).json({
            message: "Blogs fetched successfully",
            data: blogs,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get specific blog by ID
const getBlogById = async (req, res) => {
    try {
        // Fetch blog by ID
        const blog = await Blog.findById(req.params.id);

        if (!blog) {
            return res.status(404).json({ message: "Blog not found" });
        }

        res.status(200).json({
            message: "Blog fetched successfully",
            data: blog,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update blog by ID
const updateBlogById = async (req, res) => {
    try {
        const {
            blog_title,
            description,
            tags,
            meta_title,
            meta_description,
            meta_keywords,
            related_products,
        } = req.body;

        const blog = await Blog.findById(req.params.id);
        if (!blog) {
            return res.status(404).json({ message: "Blog not found" });
        }

        // Upload new image and delete old one
        const imageFile = req.files?.find(f => f.fieldname === "image");
        if (imageFile) {
            if (blog.image) await deleteFile(blog.image);
            const uploaded = await uploadFile(imageFile, "blogs", false);
            if (!uploaded.error) {
                blog.image = uploaded;
            }
        }

        // Update blog fields
        blog.blog_title = blog_title || blog.blog_title;
        blog.description = description || blog.description;
        blog.tags = tags ? tags.split(",") : blog.tags;
        blog.meta_title = meta_title || blog.meta_title;
        blog.meta_description = meta_description || blog.meta_description;
        blog.meta_keywords = meta_keywords ? meta_keywords.split(",") : blog.meta_keywords;
        blog.related_products = related_products
          ? related_products.split(",")
          : blog.related_products;

        await blog.save();

        res.status(200).json({
            message: "Blog updated successfully",
            data: blog,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete blog by ID
const deleteBlogById = async (req, res) => {
    try {
        const blog = await Blog.findById(req.params.id);
        if (!blog) {
            return res.status(404).json({ message: "Blog not found" });
        }

        // Delete image from S3
        if (blog.image) {
            await deleteFile(blog.image);
        }

        await Blog.findByIdAndDelete(req.params.id);

        res.status(200).json({
            message: "Blog deleted successfully",
            data: blog,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Export all functions
module.exports = {
    createBlog,
    getAllBlogs,
    getBlogById,
    updateBlogById,
    deleteBlogById,
};
