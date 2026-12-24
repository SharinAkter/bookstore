import jwt from "jsonwebtoken";
import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";
import User from "../models/User.js";

const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

const formatAuthResponse = (user) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    address: user.address,
    token: generateToken(user._id)
});

export const register = asyncHandler(async (req, res) => {
    const { name, email, password, phone, address } = req.body || {};

    if (!name || !email || !password) {
        throw new AppError("Please provide name, email, and password", 400);
    }

    if (password.length < 6) {
        throw new AppError("Password must be at least 6 characters", 400);
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
        throw new AppError("User already exists", 409);
    }

    const user = await User.create({
        name,
        email,
        password,
        phone,
        address,
        role: "user"
    });

    res.status(201).json({
        success: true,
        message: "Registration successful",
        data: formatAuthResponse(user)
    });
});

export const login = asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};

    if (!email || !password) {
        throw new AppError("Please provide email and password", 400);
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("+password");

    if (!user || !(await user.comparePassword(password))) {
        throw new AppError("Invalid email or password", 401);
    }

    res.status(200).json({
        success: true,
        message: "Login successful",
        data: formatAuthResponse(user)
    });
});

export const getMe = asyncHandler(async (req, res) => {
    res.status(200).json({
        success: true,
        data: req.user
    });
});

export const updateProfile = asyncHandler(async (req, res) => {
    const { name, phone, address } = req.body || {};
    const updates = {};

    if (name !== undefined) updates.name = name;
    if (phone !== undefined) updates.phone = phone;
    if (address !== undefined) updates.address = address;

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
        new: true,
        runValidators: true
    }).select("-password");

    res.status(200).json({
        success: true,
        message: "Profile updated successfully",
        data: user
    });
});

export const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
        throw new AppError("Please provide currentPassword and newPassword", 400);
    }

    if (newPassword.length < 6) {
        throw new AppError("New password must be at least 6 characters", 400);
    }

    const user = await User.findById(req.user._id).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) {
        throw new AppError("Current password is incorrect", 401);
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({
        success: true,
        message: "Password changed successfully"
    });
});

export const getAllUsers = asyncHandler(async (req, res) => {
    const users = await User.find().select("-password").sort({ createdAt: -1 });

    res.status(200).json({
        success: true,
        count: users.length,
        data: users
    });
});
