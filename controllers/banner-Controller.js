const Banner = require("../models/Banner");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");




// Create a new Banner
const createBanner = async (req, res) => {
    try {
        const { banner_type, status } = req.body;

        if (!banner_type) {
            return res.status(400).json({ message: "banner_type is required." });
        }

        const newBannerData = { banner_type, status };

        if (banner_type === "Hero Banner") {
            const heroImages = req.files.filter(file => file.fieldname === "hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]"); // expects array of links in same order
        
            if (!heroImages.length || redirectLinks.length !== heroImages.length) {
                return res.status(400).json({ message: "hero_banner_image files and redirect_links must be provided in equal count." });
            }
        
            const uploadedHeroImages = await Promise.all(
                heroImages.map(file => uploadFile(file, "banner"))
            );
        
            newBannerData.hero_banner = [{
                hero_banner_image: uploadedHeroImages.map((url, index) => ({
                    image_url: url,
                    redirect_link: redirectLinks[index],
                }))
            }];
        }        

        if (banner_type === "Offer Banner") {
            const leftImage = req.files.find(file => file.fieldname === "left_image");
            const centerImage = req.files.find(file => file.fieldname === "center_image");
            const rightImage = req.files.find(file => file.fieldname === "right_image");

            if (!leftImage || !centerImage || !rightImage) {
                return res.status(400).json({ message: "left_image, center_image, and right_image are required for Offer Banner." });
            }

            const [leftUrl, centerUrl, rightUrl] = await Promise.all([
                uploadFile(leftImage, "banner"),
                uploadFile(centerImage, "banner"),
                uploadFile(rightImage, "banner"),
            ]);

            newBannerData.offer_banner = [{
                left_image: leftUrl,
                center_image: centerUrl,
                right_image: rightUrl
            }];
        }

        if (banner_type === "Runner Banner") {
            const runnerImages = req.files.filter(file => file.fieldname === "runner_banner_image");

            if (!runnerImages.length) {
                return res.status(400).json({ message: "runner_banner_image files are required." });
            }

            const uploadedRunnerImages = await Promise.all(
                runnerImages.map(file => uploadFile(file, "banner"))
            );

            newBannerData.runner_banner = [{ runner_banner_image: uploadedRunnerImages }];
        }

        if (banner_type === "Offer Category Discount Image") {
            const discountFile = req.files.find(f => f.fieldname === "discount_coupon_image");
        
            if (!discountFile) {
                return res.status(400).json({ message: "discount_coupon_image is required." });
            }
        
            const discountImageUrl = await uploadFile(discountFile, "banner", true);
            newBannerData.offer_category_discount = [{ discount_coupon_image: discountImageUrl }];
        }
        
        // Handle Blog Hero Banner creation
        if (banner_type === "Blog Hero Banner") {
            const blogImages = req.files.filter(file => file.fieldname === "blog_hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]");

            // At least one image is required
            if (!blogImages.length) {
                return res.status(400).json({ message: "blog_hero_banner_image files are required." });
            }

            // Upload images to S3
            const uploadedBlogImages = await Promise.all(
                blogImages.map(file => uploadFile(file, "banner"))
            );

            // Map uploaded URLs with optional redirect links
            newBannerData.blog_hero_banner = uploadedBlogImages.map((url, index) => ({
                blog_hero_banner_image: url,
                redirect_link: redirectLinks[index] || "",
            }));
        }

        const newBanner = await Banner.create(newBannerData);

        res.status(201).json({
          message: `${banner_type} created successfully.`,
          data: newBanner,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get all Banners
const getAllBanners = async (req, res) => {
    try {
        const banners = await Banner.find();

        res.status(200).json({
            message: "All banners fetched successfully!",
            data: banners
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get Banner by ID
const getBannerById = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id);

        if (!banner) {
            return res.status(404).json({ message: "Banner not found" });
        }

        res.status(200).json({
            message: "Banner fetched successfully!",
            data: banner
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Banner by ID
const updateBannerById = async (req, res) => {
    try {
        const { id } = req.params;
        const { banner_type, status } = req.body;

        const banner = await Banner.findById(id);

        if (!banner) {
            return res.status(404).json({ message: "Banner not found" });
        }

        banner.banner_type = banner_type || banner.banner_type;
        banner.status = status || banner.status;

        // Handle Hero Banner update with conditional validation
        if (banner_type === "Hero Banner") {
            const heroImages = req.files.filter(file => file.fieldname === "hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]");
        
            // Reject if no new images AND no existing images
            if (!heroImages.length && (!banner.hero_banner?.[0]?.hero_banner_image?.length)) {
                return res.status(400).json({ message: "At least one hero_banner_image is required." });
            }
        
            // If new images provided, replace existing images
            if (heroImages.length) {
                if (heroImages.length !== redirectLinks.length) {
                    return res.status(400).json({ message: "hero_banner_image files and redirect_links must match in count." });
                }
        
                const uploadedHeroImages = await Promise.all(
                    heroImages.map(file => uploadFile(file, "banner"))
                );
        
                const oldImages = banner.hero_banner?.[0]?.hero_banner_image || [];
                await Promise.all(oldImages.map(img => deleteFile(img.image_url)));
        
                banner.hero_banner = [{
                    hero_banner_image: uploadedHeroImages.map((url, i) => ({
                        image_url: url,
                        redirect_link: redirectLinks[i],
                    }))
                }];
                banner.offer_banner = undefined;
                banner.runner_banner = undefined;
            }
        }        

        // Handle Offer Banner update (allow partial updates)
        if (banner_type === "Offer Banner") {
            const leftFile   = (req.files || []).find(f => f.fieldname === "left_image");
            const centerFile = (req.files || []).find(f => f.fieldname === "center_image");
            const rightFile  = (req.files || []).find(f => f.fieldname === "right_image");

            const existingOffer = banner.offer_banner?.[0] || {};
            const hasAnyNew = !!(leftFile || centerFile || rightFile);

            // If switching from other type and there was no previous offer_banner,
            // require all three on the first creation via PUT.
            const isFirstTimeOffer =
                banner.banner_type !== "Offer Banner" &&
                (!existingOffer.left_image || !existingOffer.center_image || !existingOffer.right_image);

            if (isFirstTimeOffer && (!leftFile || !centerFile || !rightFile)) {
                return res.status(400).json({
                message:
                    "For the first Offer Banner setup, please upload left_image, center_image, and right_image.",
                });
            }

            // Upload only the provided files
            const [leftUrl, centerUrl, rightUrl] = await Promise.all([
                leftFile ? uploadFile(leftFile, "banner") : Promise.resolve(null),
                centerFile ? uploadFile(centerFile, "banner") : Promise.resolve(null),
                rightFile ? uploadFile(rightFile, "banner") : Promise.resolve(null),
            ]);

            // Delete only the images that are being replaced
            const deletions = [];
            if (leftUrl && existingOffer.left_image) deletions.push(deleteFile(existingOffer.left_image));
            if (centerUrl && existingOffer.center_image) deletions.push(deleteFile(existingOffer.center_image));
            if (rightUrl && existingOffer.right_image) deletions.push(deleteFile(existingOffer.right_image));
            if (deletions.length) await Promise.all(deletions);

            // Build new offer payload keeping old ones if not replaced
            banner.offer_banner = [
                {
                left_image: leftUrl   || existingOffer.left_image,
                center_image: centerUrl || existingOffer.center_image,
                right_image: rightUrl  || existingOffer.right_image,
                },
            ];

            // Keep only one banner type populated
            banner.hero_banner = undefined;
            banner.runner_banner = undefined;
            banner.offer_category_discount = undefined;
            banner.blog_hero_banner = undefined;
        }

        // Handle Runner Banner update with conditional validation
        if (banner_type === "Runner Banner") {
            const runnerImages = req.files.filter(file => file.fieldname === "runner_banner_image");

            // Reject if no new images AND no existing images
            if (!runnerImages.length && (!banner.runner_banner?.[0]?.runner_banner_image?.length)) {
                return res.status(400).json({ message: "At least one runner_banner_image is required." });
            }

            // If new images provided, replace existing images
            if (runnerImages.length) {
                const uploadedRunnerImages = await Promise.all(
                    runnerImages.map(file => uploadFile(file, "banner"))
                );

                const oldImages = banner.runner_banner?.[0]?.runner_banner_image || [];
                await Promise.all(oldImages.map(img => deleteFile(img)));

                banner.runner_banner = [{ runner_banner_image: uploadedRunnerImages }];
                banner.hero_banner = undefined;
                banner.offer_banner = undefined;
            }
        }

        if (banner_type === "Offer Category Discount Image") {
            const discountFile = req.files.find(f => f.fieldname === "discount_coupon_image");
        
            if (!discountFile && !banner.offer_category_discount?.[0]?.discount_coupon_image) {
                return res.status(400).json({ message: "discount_coupon_image is required." });
            }
        
            if (discountFile) {
                const discountImageUrl = await uploadFile(discountFile, "banner", true);
        
                const oldImage = banner.offer_category_discount?.[0]?.discount_coupon_image;
                if (oldImage) await deleteFile(oldImage);
        
                banner.offer_category_discount = [{ discount_coupon_image: discountImageUrl }];
                banner.hero_banner = undefined;
                banner.offer_banner = undefined;
                banner.runner_banner = undefined;
            }
        }

        // Handle Blog Hero Banner update
        if (banner_type === "Blog Hero Banner") {
            const blogImages = (req.files || []).filter(file => file.fieldname === "blog_hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]");

            // Reject if no new images AND no existing images
            if (!blogImages.length && (!banner.blog_hero_banner?.length)) {
                return res.status(400).json({ message: "At least one blog_hero_banner_image is required." });
            }

            // Case 1: New images uploaded → replace all
            if (blogImages.length) {
                // Upload new images
                const uploadedBlogImages = await Promise.all(
                    blogImages.map((file) => uploadFile(file, "banner"))
                );

                // Delete old images from S3
                const oldImages = banner.blog_hero_banner || [];
                await Promise.all(oldImages.map(img => deleteFile(img.blog_hero_banner_image)));

                // Update with new images and links
                banner.blog_hero_banner = uploadedBlogImages.map((url, i) => ({
                    blog_hero_banner_image: url,
                    redirect_link: redirectLinks[i] || "",
                }));

                // Reset other banner types
                banner.hero_banner = undefined;
                banner.offer_banner = undefined;
                banner.runner_banner = undefined;
                banner.offer_category_discount = undefined;
            }

            // Case 2: Only redirect links update
            if (!blogImages.length && banner.blog_hero_banner?.length && redirectLinks.length) {
                banner.blog_hero_banner = banner.blog_hero_banner.map((item, idx) => ({
                    blog_hero_banner_image: item.blog_hero_banner_image,
                    redirect_link: redirectLinks[idx] || item.redirect_link,
                }));
            }
        }

        
        await banner.save();

        res.status(200).json({
            message: "Banner updated successfully!",
            data: banner
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Add new images into existing Hero/Runner banner
const addBannerImages = async (req, res) => {
    try {
        const { id } = req.params;
        const { banner_type } = req.body;

        // Validate banner_type
        if (!banner_type || !["Hero Banner", "Runner Banner", "Blog Hero Banner"].includes(banner_type)) {
            return res.status(400).json({ message: "Valid banner type is required" });
        }

        // Validate if files are uploaded
        const banner = await Banner.findById(id);
        if (!banner) {
            return res.status(404).json({ message: "Banner not found" });
        }

        // Append new images to Hero Banner
        if (banner_type === "Hero Banner") {
            const heroImageFiles = req.files.filter(file => file.fieldname === "hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]");
        
            if (!heroImageFiles.length || heroImageFiles.length !== redirectLinks.length) {
                return res.status(400).json({ message: "hero_banner_image files and redirect_links must match in count." });
            }
        
            // Upload new images and append to existing ones
            const uploadedHeroImages = await Promise.all(
                heroImageFiles.map(async (file) => {
                    const result = await uploadFile(file, "banner", true);
                    if (result.error) throw new Error(result.error); // surface error
                    return result;
                })
            );             
        
            const newHeroImageObjs = uploadedHeroImages.map((url, index) => ({
                image_url: url,
                redirect_link: redirectLinks[index],
            }));
        
            const existingHeroImages = banner.hero_banner?.[0]?.hero_banner_image || [];
            banner.hero_banner = [{
                hero_banner_image: [...existingHeroImages, ...newHeroImageObjs],
            }];
        }        

        // Append new images to Runner Banner
        if (banner_type === "Runner Banner") {
            const runnerImageFiles = req.files.filter(file => file.fieldname === "runner_banner_image");
            if (!runnerImageFiles.length) {
                return res.status(400).json({ message: "No runner_banner_image files uploaded." });
            }

            const uploadedRunnerImages = await Promise.all(
                runnerImageFiles.map(file => uploadFile(file, "banner"))
            );

            const existingRunnerImages = banner.runner_banner?.[0]?.runner_banner_image || [];
            banner.runner_banner = [{ runner_banner_image: [...existingRunnerImages, ...uploadedRunnerImages] }];
        }

        // Add images to Blog Hero Banner without replacing existing ones
        if (banner_type === "Blog Hero Banner") {
            const blogImageFiles = req.files.filter(file => file.fieldname === "blog_hero_banner_image");
            const redirectLinks = JSON.parse(req.body.redirect_links || "[]");

            // Validate at least one new image
            if (!blogImageFiles.length) {
                return res.status(400).json({ message: "No blog_hero_banner_image files uploaded." });
            }

            // Upload new images
            const uploadedBlogImages = await Promise.all(
                blogImageFiles.map(file => uploadFile(file, "banner"))
            );

            // Create new image objects
            const newBlogImages = uploadedBlogImages.map((url, index) => ({
                blog_hero_banner_image: url,
                redirect_link: redirectLinks[index] || "",
            }));

            // Merge existing and new images
            const existingBlogImages = banner.blog_hero_banner || [];
            banner.blog_hero_banner = [...existingBlogImages, ...newBlogImages];
        }

        await banner.save();

        res.status(200).json({
            message: "Images added successfully!",
            data: banner
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Remove an existing image from Hero/Runner banner
const removeBannerImage = async (req, res) => {
    try {
        const { id } = req.params;
        const { banner_type, image_url } = req.body;

        // Validate input
        if (!banner_type || !["Hero Banner", "Runner Banner", "Blog Hero Banner"].includes(banner_type)) {
            return res.status(400).json({ message: "Valid banner type is required." });
        }

        if (!image_url) {
            return res.status(400).json({ message: "image_url is required." });
        }

        const banner = await Banner.findById(id);
        if (!banner) {
            return res.status(404).json({ message: "Banner not found" });
        }

        // Remove image from Hero Banner array
        if (banner_type === "Hero Banner") {
            const existingImages = banner.hero_banner?.[0]?.hero_banner_image || [];
            banner.hero_banner = [{
                hero_banner_image: existingImages.filter(img => img.image_url !== image_url),
            }];
        }

        // Remove image from Runner Banner array
        if (banner_type === "Runner Banner") {
            const existingImages = banner.runner_banner?.[0]?.runner_banner_image || [];
            banner.runner_banner = [{ runner_banner_image: existingImages.filter(img => img !== image_url) }];
        }

        // Remove a specific image from Blog Hero Banner
        if (banner_type === "Blog Hero Banner") {
            const existingImages = banner.blog_hero_banner || [];
            banner.blog_hero_banner = existingImages.filter(
                img => img.blog_hero_banner_image !== image_url
            );
        }

        await deleteFile(image_url); // delete the image from S3

        // Save the updated banner
        await banner.save();

        res.status(200).json({
            message: "Image removed successfully!",
            data: banner
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete Banner by ID
const deleteBannerById = async (req, res) => {
    try {
        const { id } = req.params;

        const banner = await Banner.findById(id);

        if (!banner) {
            return res.status(404).json({ message: "Banner not found" });
        }

        if (banner.banner_type === "Hero Banner") {
            const images = banner.hero_banner?.[0]?.hero_banner_image || [];
            await Promise.all(images.map(img => deleteFile(img.image_url)));
        }
        

        if (banner.banner_type === "Offer Banner") {
            const offer = banner.offer_banner?.[0];

            if (offer) {
                await Promise.all([
                    deleteFile(offer.left_image),
                    deleteFile(offer.center_image),
                    deleteFile(offer.right_image),
                ]);
            }
        }

        if (banner.banner_type === "Runner Banner") {
            const images = banner.runner_banner?.[0]?.runner_banner_image || [];
            await Promise.all(images.map(img => deleteFile(img)));
        }

        if (banner.banner_type === "Offer Category Discount Image") {
            const img = banner.offer_category_discount?.[0]?.discount_coupon_image;
            if (img) await deleteFile(img);
        }
        
        // Delete Blog Hero Banner images from S3
        if (banner.banner_type === "Blog Hero Banner") {
            const images = banner.blog_hero_banner || [];
            await Promise.all(images.map(img => deleteFile(img.blog_hero_banner_image)));
        }

        await Banner.findByIdAndDelete(id);

        res.status(200).json({
            message: "Banner deleted successfully",
            data: banner
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createBanner,
    getAllBanners,
    getBannerById,
    updateBannerById,
    deleteBannerById,
    addBannerImages,
    removeBannerImage
};
