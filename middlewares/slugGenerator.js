const Blog = require("../models/Blog");
const slugify = require("slugify");

const generateUniqueSlug = async (title) => {
    let baseSlug = slugify(title, { lower: true, strict: true });
    let uniqueSlug = baseSlug;
    let count = 1;

    while (await Blog.findOne({ slug: uniqueSlug })) {
        uniqueSlug = `${baseSlug}-${count}`;
        count++;
    }

    return uniqueSlug;
};

module.exports = { generateUniqueSlug };
