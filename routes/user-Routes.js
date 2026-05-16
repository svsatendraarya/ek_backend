const express = require("express");
const router = express.Router();
const { 
    createUser,
    loginUser,
    verifyToken,
    refereshToken,
    getAllUsers,
    getUserById,
    updateUserById,
    deleteUserById,
    logoutUser,
    changeUserAccountStatus,
    userRequestResetPassword,
    userResetPassword,
    changeUserPassword,

 } = require("../controllers/user-Controller");


// Public Routes
// No token is required for these routes
router.post("/signup", createUser); // Create a new User

router.post("/login", loginUser); // Login a User

router.get("/", getAllUsers); // Get all Users

router.delete("/:id", deleteUserById); // Delete a User by ID 

// Request password reset
router.post("/request-password-reset", userRequestResetPassword); 

// Reset password with token
router.post("/reset-password/:token", userResetPassword); 

// Change User Account Status
router.put("/account-status/:id", changeUserAccountStatus);


// Protected Routes
// These routes require the `verifyToken` middleware
router.get("/:id", verifyToken, getUserById); // Get a User by ID

router.put("/:id", verifyToken, updateUserById); // Update a User by ID

router.post("/logout/:id", verifyToken, logoutUser); // Logout a User by id and token

// Refresh a User token and get the User by ID
// router.post("/refresh", refereshToken, getUserById); 

// Change password (logged-in user)
router.put("/change-password/:id", verifyToken, changeUserPassword);

module.exports = router;