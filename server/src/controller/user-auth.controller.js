import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const refreshCookieName = "roomiRefreshToken";
const refreshCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/v1/users",
    maxAge: 10 * 24 * 60 * 60 * 1000,
};
const clearRefreshCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/v1/users",
};

const requireTokenSecrets = () => {
    if (!process.env.ACCESS_TOKEN_SECRET || !process.env.REFRESH_TOKEN_SECRET) {
        throw new ApiError(500, "User token configuration is missing");
    }
};

const userSummary = (user) => ({
    id: user._id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
});

const createSession = async (user, res, statusCode, message) => {
    requireTokenSecrets();
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();
    user.refreshToken = await bcrypt.hash(refreshToken, 12);
    await user.save();

    res.cookie(refreshCookieName, refreshToken, refreshCookieOptions);
    res.status(statusCode).json({
        success: true,
        message,
        data: { accessToken, user: userSummary(user) },
    });
};

const validPassword = (password) =>
    typeof password === "string" && password.length >= 8 && Buffer.byteLength(password, "utf8") <= 72;

export const registerUser = asyncHandler(async (req, res) => {
    const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
    const username = typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = req.body?.password;

    if (fullName.length < 2 || fullName.length > 80) {
        throw new ApiError(400, "Full name must be between 2 and 80 characters");
    }
    if (!/^[a-z0-9_]{3,32}$/.test(username)) {
        throw new ApiError(400, "Username must be 3-32 letters, numbers, or underscores");
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiError(400, "A valid email address is required");
    }
    if (!validPassword(password)) {
        throw new ApiError(400, "Password must be 8-72 UTF-8 bytes");
    }

    const user = await User.create({ fullName, username, email, password });
    await createSession(user, res, 201, "Account created");
});

export const loginUser = asyncHandler(async (req, res) => {
    const identifier = typeof req.body?.identifier === "string"
        ? req.body.identifier.trim().toLowerCase()
        : "";
    const password = req.body?.password;
    if (!identifier || typeof password !== "string") {
        throw new ApiError(400, "Username or email and password are required");
    }

    const user = await User.findOne({
        $or: [{ username: identifier }, { email: identifier }],
    }).select("+password +refreshToken");

    if (!user || !(await user.isPasswordCorrect(password))) {
        throw new ApiError(401, "Invalid username/email or password");
    }

    await createSession(user, res, 200, "Login successful");
});

export const refreshUserSession = asyncHandler(async (req, res) => {
    requireTokenSecrets();
    const refreshToken = req.cookies?.[refreshCookieName];
    if (!refreshToken) {
        throw new ApiError(401, "Refresh session not found; please sign in again");
    }

    let decoded;
    try {
        decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
    } catch {
        res.clearCookie(refreshCookieName, clearRefreshCookieOptions);
        throw new ApiError(401, "Refresh session expired; please sign in again");
    }

    const user = await User.findById(decoded?._id).select("+refreshToken");
    if (!user?.refreshToken || !(await bcrypt.compare(refreshToken, user.refreshToken))) {
        res.clearCookie(refreshCookieName, clearRefreshCookieOptions);
        throw new ApiError(401, "Refresh session is invalid; please sign in again");
    }

    await createSession(user, res, 200, "Session refreshed");
});

export const logoutUser = asyncHandler(async (req, res) => {
    const refreshToken = req.cookies?.[refreshCookieName];
    if (refreshToken && process.env.REFRESH_TOKEN_SECRET) {
        try {
            const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
            const user = await User.findById(decoded?._id).select("+refreshToken");
            if (user?.refreshToken && await bcrypt.compare(refreshToken, user.refreshToken)) {
                user.refreshToken = undefined;
                await user.save();
            }
        } catch (error) {
            if (error?.name !== "JsonWebTokenError" && error?.name !== "TokenExpiredError") {
                throw error;
            }
        }
    }

    res.clearCookie(refreshCookieName, clearRefreshCookieOptions);
    res.status(200).json({ success: true, message: "Logout successful" });
});
