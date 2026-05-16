const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");
const {
    createBlog,
    getAllBlogs,
    getBlogById,
    updateBlogById,
    deleteBlogById,
} = require("../controllers/blog-Controller");

// Create new blog
router.post("/", upload, createBlog);

// Get all blogs
router.get("/", getAllBlogs);

// Get single blog
router.get("/:id", getBlogById);

// Update blog
router.put("/:id", upload, updateBlogById);

// Delete blog
router.delete("/:id", deleteBlogById);

module.exports = router;
