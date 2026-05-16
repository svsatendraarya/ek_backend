const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { sendGenericEmail } = require("../middlewares/sendEmail");
const logAction = require("../middlewares/auditLogger");


// Create a new User
const createUser = async (req, res) => {
    try {
        const { name, email, phone_number, password, address, user_role, dob_date, anniversary_date} = req.body;

        // Check if the user already exists 
        const existingUser = await User.findOne({
            $or: [{ email }, { phone_number }],
        });
        if (existingUser) {
            return res.status(400).json({ message: "User already exists" });
        }

        // Hash the password
        const hashPassword = await bcrypt.hash(password, 12);

        // Create a new user
        const newUser = new User({
            name,
            email,
            phone_number,
            password: hashPassword,
            address,
            user_role,
            dob_date,
            anniversary_date
        });

        // Save the user
        await newUser.save();

        // Log the creation of a new user
        await logAction({
            action_type: "CREATE_USER",
            user_id: newUser._id,
            metadata: { user_name: newUser.name }
        });


        // Return the user
        res.status(201).json({
            message: "User created successfully!",
            data: newUser,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


// Login a User
const loginUser = async (req, res) => {
    try {
        const { login, password } = req.body;

        // Find the user by email or phone_number
        const user = await User.findOne({
            $or: [{ email: login }, { phone_number: login }],
        });
        if (!user) {
            await logAction({
                action_type: "LOGIN_ATTEMPT",
                status: "Failed",
                metadata: { reason: "User not found", login }
            });            
            return res.status(400).json({ message: "User not found" });
        }

        // Check the account status
        if (user.account_status !== "ACTIVE") {
            await logAction({
                action_type: "LOGIN_ATTEMPT",
                user_id: user._id,
                status: "Failed",
                metadata: { user_name: user.name, reason: `Account is ${user.account_status}` }
            });            
            return res.status(403).json({
                message: `You cannot login because your account is ${user.account_status}.`,
            });
        }

        // Verify the password
        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) {
            await logAction({
                action_type: "LOGIN_ATTEMPT",
                user_id: user._id,
                status: "Failed",
                metadata: { user_name: user.name, reason: "Invalid credentials" }
            });            
            return res.status(400).json({ message: "Invalid credentials" });
        }

        // Generate a new session ID (random unique ID)
        const sessionId = `session_${crypto.randomBytes(16).toString("hex")}`;

        // Generate a JWT token
        const token = jwt.sign(
            {
                id: user._id,
                email: user.email,
                user_role: user.user_role,
                sessionId, // Store session ID in JWT payload
            },
            process.env.JWT_SECRET,
            { expiresIn: "24h" }
        );

        // Set token as a cookie with the session ID
        res.cookie(sessionId, token, {
            path: "/",
            httpOnly: true,
            sameSite: "None",
            secure: true,
            expires: new Date(Date.now() + 1000 * 60 * 60 * 24), // 1 hour
        });

        // Store session in user database (optional, for multiple device tracking)
        user.sessionId = sessionId;
        await user.save();

        // Log successful login
        await logAction({
            action_type: "LOGIN_ATTEMPT",
            user_id: user._id,
            metadata: { user_name: user.name }
        });      


        res.status(200).json({
            message: "User logged in successfully!",
            user,
            token,
            sessionId, // Return session ID for debugging
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Get All Users
const getAllUsers = async (req, res) => {
    try {
        const users = await User.find().select("-password -resetPasswordExpire -resetPasswordToken");
        
        // Return the users
        res.status(200).json({
            message: "All users fetched successfully!",
            data: users,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


// Verify Token middleware
const verifyToken = (req, res, next) => {
    let token = null;

    // 1 First, try to get token from Authorization header (Bearer token)
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
    }

    // 2 If not found, fallback to cookie
    if (!token) {
        const cookies = req.headers.cookie;
        if (!cookies) {
            return res.status(401).json({ message: "Unauthorized: Token not found" });
        }

        // Parse all cookies and find the one that starts with "session_"
        const cookieList = cookies.split("; ").reduce((acc, cookie) => {
            const [key, value] = cookie.split("=");
            acc[key] = value;
            return acc;
        }, {});

        // Find the session cookie dynamically
        const sessionCookieKey = Object.keys(cookieList).find((key) => key.startsWith("session_"));
        if (!sessionCookieKey) {
            return res.status(403).json({ message: "Forbidden: Session token missing" });
        }

        token = cookieList[sessionCookieKey]; // Extract JWT from session cookie
    }

    // 3 If still no token found
    if (!token) {
        return res.status(401).json({ message: "Unauthorized: No token provided" });
    }

    // 4 Verify the token
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({ message: "Invalid token" });
        }

        req.user = decoded.id; // You can also assign decoded directly if needed
        req.sessionId = decoded.sessionId; // Store session ID for further validation
        next();
    });
};




// // Refresh Token Middleware
// const refereshToken = async (req, res) => {
//     const cookies = req.headers.cookie;
//     if (!cookies) {
//         return res.status(400).json({ message: "Token not found" });
//     }
    
//     const prevToken = cookies.split("=")[1];
//     if (!prevToken) {
//         return res.status(400).json({ message: "Token not found" });
//     }

//     // Verify the previous token
//     jwt.verify(String(prevToken), process.env.JWT_SECRET, (err, user) => {
//         if (err) {
//             return res.status(403).json({ message: "Authencation failed" });
//         }

//         // Generate a new token
//         const newToken = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
//             expiresIn: "30s", // Token expiration time: 30 seconds
//         });

//         // Set the new token in cookies
//         res.cookie(String(user.id), newToken, {
//             path: "/",
//             httpOnly: true,
//             sameSite: "lax",
//             expires: new Date(Date.now() + 1000 * 30), // 30 seconds
//         });

//         // Return the new token in the response
//         res.status(200).json({ message: "Token refreshed successfully!" });
//     });
// };


// Get a User by ID
const getUserById = async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select("-password -resetPasswordExpire -resetPasswordToken");
        if (!user) {
            return res.status(404).json({ message: "User not found"});
        }

        // Return the user
        res.status(200).json(user);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Update a User by ID
const updateUserById = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, email, phone_number, user_role, dob_date, anniversary_date } = req.body;

        // Allowed fields to update
        const allowedFields = ["name", "email", "phone_number", "user_role", "dob_date", "anniversary_date"];
        const fieldsToUpdate = Object.keys(req.body);

        // Check for disallowed fields
        const disallowedFields = fieldsToUpdate.filter(field => !allowedFields.includes(field));
        if (disallowedFields.length > 0) {
            return res.status(400).json({
                message: `You cannot update the following field(s): ${disallowedFields.join(", ")}`,
            });
        }

        // Check if the new user_role is valid
        const validRoles = ["Admin", "Customer", "Product Manager", "Content Admin", "Order Manager", "Inventory Manager", "Backend Manager"];
        if (user_role && !validRoles.includes(user_role)) {
            return res.status(400).json({ message: `Invalid user role. Allowed roles are: ${validRoles.join(", ")}` });
        }

        // Check if email or phone_number is already taken by another user
        if (email || phone_number) {
            const existingUser = await User.findOne({
                $or: [
                    email ? { email } : null,
                    phone_number ? { phone_number } : null
                ].filter(Boolean), // remove nulls
                _id: { $ne: id } // exclude current user
            });

            if (existingUser) {
                return res.status(400).json({
                    message: "Email or phone number already in use by another user.",
                });
            }
        }

        // Update only allowed fields
        const updatedData = {};
        if (name) updatedData.name = name;
        if (email) updatedData.email = email;
        if (phone_number) updatedData.phone_number = phone_number;
        if (user_role) updatedData.user_role = user_role;
        if (dob_date) updatedData.dob_date = dob_date;
        if (anniversary_date) updatedData.anniversary_date = anniversary_date;

        const updatedUser = await User.findByIdAndUpdate(id, updatedData, { new: true }).select("-password");
        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        // Log the update user profile action with relevant metadata
        await logAction({
            action_type: "UPDATE_USER_PROFILE",
            user_id: updatedUser._id,
            metadata: {
                user_name: updatedUser.name,
                updated_fields: Object.keys(req.body)
            }
        });  

        // Return the updated user
        res.status(200).json({
            message: "User updated successfully!",
            data: updatedUser,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Delete a User by ID
const deleteUserById = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the user by id and delete
        const deletedUser = await User.findByIdAndDelete(id).select("-password");
        if (!deletedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        // Log audit trail for deleted user
        await logAction({
            action_type: "DELETE_USER",
            admin_id: req.user || null,
            user_id: deletedUser._id,
            metadata: {
                user_name: deletedUser.name,
                deleted_user_email: deletedUser.email
            }
        });


        // Return the deleted user
        res.status(200).json({
            message: "User deleted successfully!",
            data: deletedUser,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Logout a User 
const logoutUser = async (req, res) => {
    try {
        const cookies = req.headers.cookie;
        if (!cookies) {
            return res.status(400).json({ message: "Token not found" });
        }

        // Find the session cookie dynamically
        const sessionCookieKey = Object.keys(cookies.split("; ").reduce((acc, cookie) => {
            const [key, value] = cookie.split("=");
            acc[key] = value;
            return acc;
        }, {})).find((key) => key.startsWith("session_"));

        if (!sessionCookieKey) {
            return res.status(400).json({ message: "Session cookie not found" });
        }

        // Clear the session cookie
        res.clearCookie(sessionCookieKey, {
            path: "/",
            httpOnly: true,
            sameSite: "None",
            secure: true,
        });

        // Fetch user details using req.user (set from JWT middleware)
        const user = await User.findById(req.user).select("name");

        // Log audit trail for user logout
        await logAction({
            action_type: "LOGOUT",
            user_id: req.user || null,
            metadata: {
                user_name: user?.name || "Unknown"
            }
        });

        res.status(200).json({ message: "User logged out successfully!" });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Change User Account Status
const changeUserAccountStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { account_status } = req.body;

        // validation account_status field
        const validStatuses = ["ACTIVE", "INACTIVE", "BLOCKED", "DEACTIVATE"];
        if (!validStatuses.includes(account_status)) {
            return res.status(400).json({
                message: `Invalid account_status. Allowed values are: ${validStatuses.join(", ")}`,
            });
        }

        // Update the account status
        const updatedUser = await User.findByIdAndUpdate(
            id,
            { account_status },
            { new: true }
        ).select("-password");

        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        // Log audit trail for account status change
        await logAction({
            action_type: "CHANGE_ACCOUNT_STATUS",
            admin_id: req.user || null,
            user_id: updatedUser._id,
            metadata: {
                user_name: updatedUser.name,
                new_status: account_status
            }
        });        


        // Return the updated user
        res.status(200).json({
            message: "User account status updated successfully!",
            data: updatedUser,
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Reset User Password
const userRequestResetPassword = async (req, res) => {
    try {
        const { email } = req.body;

        // Find the user by email 
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        // Generate a reset token 
        const token = crypto.randomBytes(32).toString("hex");
        user.resetPasswordToken = token;
        user.resetPasswordExpire = Date.now() + 3600000; // 1 hour

        // Save the user
        await user.save();

        // Create a reset URL
        const resetURL = `${process.env.FRONTEND_URL}/reset-password/${token}`;

        // Send the reset URL to the user's email
        const message = `
            <h1>Password Reset Request</h1>
            <p>Please use the following link to reset your password:</p>
            <a href="${resetURL}">${resetURL}</a>
        `;

        await sendGenericEmail({
            to: user.email,
            subject: "Password Reset Request",
            html: message,
        });
        
        res.status(200).json({
            message: "Password reset link sent to your email"
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// User Reset Password
const userResetPassword = async (req, res) => {
    try {
        const { token } = req.params;
        const { newPassword } = req.body;
        

        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long." });
        }

        // Find the user by token
        const user = await User.findOne({
            resetPasswordToken: token,
            resetPasswordExpire: { $gt: Date.now() }
        });
        
        if (!user) {
            return res.status(400).json({
                message: "Invalid or expired password reset token"
            });
        }
        
        // Hash the new password
        const hashedPassword = await bcrypt.hash(newPassword, 12);
        user.password = hashedPassword;

        // Clear the reset fields
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;

        await user.save();

        // Logs a password reset action for a user
        await logAction({
            action_type: "RESET_PASSWORD",
            user_id: user._id,
            metadata: { user_name: user.name }
        });
        
        
        // Send confirmation email
        const mailOptions = {
            to: user.email,
            subject: "Password Reset Confirmation",
            html: `Your password has been successfully reset. If you did not request this change, please contact our support immediately.`
        };

        await sendGenericEmail(mailOptions);

        res.status(200).json({
            message: "Password reset successfully!"
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};




// Change User Password
const changeUserPassword = async (req, res) => {
    try {
        const { id } = req.params;
        const { oldPassword, newPassword } = req.body;

        // Find the user by id 
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        // Verify the old password
        const isMatch = await bcrypt.compare(oldPassword, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Incorrect old password" });
        }

        // Hash the new password and save it
        const hashedNewPassword = await bcrypt.hash(newPassword, 12);
        user.password = hashedNewPassword;
        await user.save();

        // Audit Log for the user change password
        await logAction({
            action_type: "CHANGE_PASSWORD",
            user_id: user._id,
            metadata: { user_name: user.name }
        });
        

        res.status(200).json({
            message: "Password changed successfully!"
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};



// Export the controller functions
module.exports = {
    createUser,
    loginUser,
    verifyToken,
    // refereshToken,
    getAllUsers,
    getUserById,
    updateUserById,
    deleteUserById,
    logoutUser,
    changeUserAccountStatus,
    userRequestResetPassword,
    userResetPassword,
    changeUserPassword,
};
