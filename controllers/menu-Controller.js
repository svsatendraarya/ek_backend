// controllers/menu-Controller.js

const Menu = require("../models/Menu");
const { uploadFile, deleteFile } = require("../mediaHelper/upload");


// Create a new menu
const createMenu = async (req, res) => {
    try {
        let { name, items } = req.body;

        try {
            items = JSON.parse(items);
        } catch {
            return res.status(400).json({ message: "Invalid items format" });
        }

        const existingMenu = await Menu.findOne({ name });
        if (existingMenu) {
            return res.status(400).json({ message: "Menu already exists" });
        }

        const labels = items.map(item => item.label);
        if (new Set(labels).size !== labels.length) {
            return res.status(400).json({ message: "Menu item labels must be unique" });
        }

        const newMenu = new Menu({ name, items });
        await newMenu.save();

        return res.status(201).json({ message: "Menu created successfully", data: newMenu });
    } catch (error) {
        res.status(500).json({ message: "Failed to create menu", error: error.message });
    }
};




// add a new menu item
const addMenuItem = async (req, res) => {
    try {
        const { menu_id } = req.params;
        const { label, link, parent_id, image_redirect_url } = req.body;

        const menu = await Menu.findById(menu_id);
        if (!menu) {
            return res.status(404).json({ message: "Menu not found" });
        }

        let image = "";
        if (req.files && req.files.length > 0) {
            const uploaded = await uploadFile(req.files[0], "menu", true);
            if (uploaded.error) {
                return res.status(400).json({ message: uploaded.error });
            }
            image = uploaded;
        }

        const newItem = { label, link, image, image_redirect_url };

        const insertItem = (items) => {
            for (let item of items) {
                if (item._id.toString() === parent_id) {
                    if (!item.inner_items) item.inner_items = [];
                    item.inner_items.push(newItem);
                    return true;
                }
                if (item.inner_items) {
                    for (let inner of item.inner_items) {
                        if (inner._id.toString() === parent_id) {
                            if (!inner.sub_inner_items) inner.sub_inner_items = [];
                            inner.sub_inner_items.push(newItem);
                            return true;
                        }
                    }
                    if (insertItem(item.inner_items)) return true;
                }
            }
            return false;
        };

        if (parent_id) {
            const inserted = insertItem(menu.items);
            if (!inserted) {
                return res.status(404).json({ message: "Parent item not found" });
            }
        } else {
            menu.items.push(newItem);
        }

        await menu.save();

        res.status(200).json({
            message: "Menu item added successfully",
            data: menu
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get All Menus
const getAllMenus = async (req, res) => {
    try {
        const menus = await Menu.find();

        res.status(200).json({
            message: "Menus fetched successfully",
            data: menus 
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Get specific Menu by ID
const getMenuById = async (req, res) => {
    try {
        const { menu_id } = req.params;
        const menu = await Menu.findById(menu_id);
        if (!menu) {
            return res.status(404).json({ message: "Menu not found" });
        }
        res.status(200).json({ message: "Menu fetched successfully", data: menu });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update Menu by ID
const updateMenuById = async (req, res) => {
    try {
        const { menu_id } = req.params;
        let { name, items } = req.body;

        try {
            items = JSON.parse(items);
        } catch {
            return res.status(400).json({ message: "Invalid items format" });
        }

        const existing = await Menu.findOne({ name, _id: { $ne: menu_id } });
        if (existing) {
            return res.status(400).json({ message: "Another menu with this name already exists" });
        }

        // Map file fields from req.files
        const fileMap = {};
        if (req.files && req.files.length > 0) {
            for (const file of req.files) {
                const uploaded = await uploadFile(file, "menu", true);
                if (uploaded.error) {
                    return res.status(400).json({ message: uploaded.error });
                }
                fileMap[file.fieldname] = uploaded;
            }
        }

        // Recursively assign image URLs from fileMap based on _file_key
        const assignImages = (itemsList, existingList = []) => {
          return itemsList.map((item, index) => {
            const newItem = { ...item };
            const existingItem =
              existingList.find(
                (ex) => ex._id?.toString() === item._id?.toString()
              ) || {};

            // Recursively assign image and children
            if (newItem.inner_items?.length) {
              newItem.inner_items = assignImages(
                newItem.inner_items,
                existingItem.inner_items || []
              );
            }
            if (newItem.sub_inner_items?.length) {
              newItem.sub_inner_items = assignImages(
                newItem.sub_inner_items,
                existingItem.sub_inner_items || []
              );
            }

            // Assign image
            if (newItem._file_key && fileMap[newItem._file_key]) {
              // Delete old image if replacing
              if (
                existingItem.image &&
                existingItem.image !== fileMap[newItem._file_key]
              ) {
                deleteFile(existingItem.image);
              }
              newItem.image = fileMap[newItem._file_key];
            } else if (existingItem.image) {
              newItem.image = existingItem.image; // preserve old image if no new one
            }

            delete newItem._file_key;
            return newItem;
          });
        };        

        const existingMenu = await Menu.findById(menu_id);
        const finalItems = assignImages(items, existingMenu?.items || []);


        const updatedMenu = await Menu.findByIdAndUpdate(
            menu_id,
            { name, items: finalItems },
            { new: true }
        );

        if (!updatedMenu) {
            return res.status(404).json({ message: "Menu not found" });
        }

        res.status(200).json({ message: "Menu updated successfully", data: updatedMenu });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Remove Specific Menu Item by ID with menuID
const removeMenuItemById = async (req, res) => {
    try {
        const { menu_id, item_id } = req.params;

        const menu = await Menu.findById(menu_id);
        if (!menu) {
            return res.status(404).json({ message: "Menu not found" });
        }

        const collectAndRemove = (items) => {
            return items.filter(item => {
                if (item._id.toString() === item_id) {
                    if (item.image) deleteFile(item.image); // delete image
                    return false;
                }

                if (item.inner_items) {
                    item.inner_items = collectAndRemove(item.inner_items);
                }
                if (item.sub_inner_items) {
                    item.sub_inner_items = collectAndRemove(item.sub_inner_items);
                }
                return true;
            });
        };

        menu.items = collectAndRemove(menu.items);
        await menu.save();

        res.status(200).json({
            message: "Menu item removed successfully",
            data: menu
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete menu by ID
const deleteMenuById = async (req, res) => {
    try {
        const { menu_id } = req.params;
        const menu = await Menu.findById(menu_id);
        if (!menu) {
            return res.status(404).json({ message: "Menu not found" });
        }

        const deleteImagesRecursive = (items) => {
            for (let item of items) {
                if (item.image) deleteFile(item.image);
                if (item.inner_items) deleteImagesRecursive(item.inner_items);
                if (item.sub_inner_items) deleteImagesRecursive(item.sub_inner_items);
            }
        };

        deleteImagesRecursive(menu.items);

        const deleted = await Menu.findByIdAndDelete(menu_id);

        res.status(200).json({
            message: "Menu deleted successfully",
            data: deleted
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




module.exports = {
    createMenu,
    addMenuItem,
    getAllMenus,
    getMenuById,
    updateMenuById,
    removeMenuItemById,
    deleteMenuById,
}