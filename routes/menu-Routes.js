// routes/menu-Routes.js

const express = require("express");
const router = express.Router();
const { upload } = require("../mediaHelper/upload");

const {
    createMenu,
    addMenuItem,
    getAllMenus,
    getMenuById,
    updateMenuById,
    removeMenuItemById,
    deleteMenuById,
} = require("../controllers/menu-Controller");

// Create a new menu (optional file support)
router.post("/", upload, createMenu);

// Add a new item to the menu with image upload support
router.post("/:menu_id/item", upload, addMenuItem);

// Get all menus
router.get("/", getAllMenus);

// Get specific menu by ID
router.get("/:menu_id", getMenuById);

// Update menu by ID (image_redirect_url and item structure)
router.put("/:menu_id", upload, updateMenuById);

// Remove a nested menu item (handles image deletion)
router.delete("/:menu_id/item/:item_id", removeMenuItemById);

// Delete entire menu (recursive image deletion)
router.delete("/:menu_id", deleteMenuById);

module.exports = router;
