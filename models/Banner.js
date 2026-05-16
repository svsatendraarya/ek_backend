const mongoose = require("mongoose");

const heroBannerSchema = new mongoose.Schema({
    hero_banner_image: [
        {
            image_url: {
                type: String,
                required: true,
            },
            redirect_link: {
                type: String,
                required: true,
            },
        }
    ]
}, { _id: false });

const offerBannerSchema = new mongoose.Schema({
    left_image: {
        type: String,
        required: true,
    },
    center_image: {
        type: String,
        required: true,
    },
    right_image: {
        type: String,
        required: true,
    },
}, { _id: false });

const runnerBannerSchema = new mongoose.Schema({
    runner_banner_image: {
        type: [String],
        required: true,
    }
}, { _id: false });


const offerCategoryDiscountSchema = new mongoose.Schema({
    discount_coupon_image: {
        type: String,
        required: true,
    },
}, { _id: false });

const blogHeroBannerSchema = new mongoose.Schema({
    blog_hero_banner_image: {
        type: String,
        required: true,
    },
    redirect_link: {
        type: String,
        required: false,
    },
}, { _id: false });


const bannerSchema = new mongoose.Schema({
    banner_type: {
        type: String,
        enum: [
            "Hero Banner",
            "Offer Banner",
            "Runner Banner",
            "Offer Category Discount Image",
            "Blog Hero Banner",
        ],
        required: true,
    },

    hero_banner: {
        type: [heroBannerSchema],
        validate: {
            validator(val) {
                return this.banner_type !== "Hero Banner" || (val && val.length > 0);
            },
            message: "hero_banner is required when banner_type is 'Hero Banner'."
        }
    },

    offer_banner: {
        type: [offerBannerSchema],
        validate: {
            validator(val) {
                return this.banner_type !== "Offer Banner" || (val && val.length > 0);
            },
            message: "offer_banner is required when banner_type is 'Offer Banner'."
        }
    },

    runner_banner: {
        type: [runnerBannerSchema],
        validate: {
            validator(val) {
                return this.banner_type !== "Runner Banner" || (val && val.length > 0);
            },
            message: "runner_banner is required when banner_type is 'Runner Banner'."
        }
    },

    offer_category_discount: {
        type: [offerCategoryDiscountSchema],
        validate: {
            validator(val) {
                return this.banner_type !== "Offer Category Discount Image" || (val && val.length > 0);
            },
            message: "discount_coupon_image is required when banner_type is 'Offer Category Discount Image'."
        }
    },

    blog_hero_banner: {
        type: [blogHeroBannerSchema],
        validate: {
            validator(val) {
                return this.banner_type !== "Blog Hero Banner" || (val && val.length > 0);
            },
            message: "blog hero banner is required when banner type is 'Blog Hero Banner'."
        }
    },


    status: {
        type: String,
        enum: ["ACTIVE", "INACTIVE"],
        default: "ACTIVE",
    },
}, {
    timestamps: true,
    versionKey: false,
});

module.exports = mongoose.model("Banner", bannerSchema);
