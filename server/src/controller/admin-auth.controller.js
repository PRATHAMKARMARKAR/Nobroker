import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { timingSafeEqual } from "node:crypto";
import { Admin } from "../models/admin.models.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const passwordIsValid = (password) =>
    typeof password === "string" && password.length >= 8 && Buffer.byteLength(password, "utf8") <= 72;

const matchesSetupKey = (providedKey, configuredKey) => {
    if (typeof providedKey !== "string" || !configuredKey) {
        return false;
    }

    const providedBuffer = Buffer.from(providedKey);
    const configuredBuffer = Buffer.from(configuredKey);
    return providedBuffer.length === configuredBuffer.length
        && timingSafeEqual(providedBuffer, configuredBuffer);
};

export const setupAdmin = asyncHandler(async (req, res) => {
    const setupKey = process.env.ADMIN_SETUP_KEY;
    if (!setupKey) {
        throw new ApiError(503, "Admin setup is not configured");
    }
    if (!matchesSetupKey(req.get("x-admin-setup-key"), setupKey)) {
        throw new ApiError(401, "Invalid admin setup key");
    }

    if (await Admin.exists({})) {
        throw new ApiError(409, "An admin account has already been created");
    }

    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const password = req.body?.password;
    if (username.length < 3 || username.length > 32 || !passwordIsValid(password)) {
        throw new ApiError(400, "Username must be 3-32 characters and password must be 8-72 UTF-8 bytes");
    }

    const admin = await Admin.create({
        username,
        password: await bcrypt.hash(password, 12),
    });

    res.status(201).json({
        success: true,
        message: "Initial admin account created",
        data: { id: admin._id, username: admin.username },
    });
});

export const loginAdmin = asyncHandler(async (req, res) => {
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const password = req.body?.password;
    if (!username || typeof password !== "string") {
        throw new ApiError(400, "Username and password are required");
    }
    if (!process.env.ACCESS_TOKEN_SECRET) {
        throw new ApiError(500, "Access token configuration is missing");
    }

    const admin = await Admin.findOne({ username }).select("+password");
    if (!admin || !(await bcrypt.compare(password, admin.password))) {
        throw new ApiError(401, "Invalid username or password");
    }

    const accessToken = jwt.sign(
        { _id: admin._id.toString(), role: "admin" },
        process.env.ACCESS_TOKEN_SECRET,
        { expiresIn: "1d" },
    );

    res.status(200).json({
        success: true,
        message: "Admin login successful",
        data: {
            accessToken,
            admin: { id: admin._id, username: admin.username },
        },
    });
});
