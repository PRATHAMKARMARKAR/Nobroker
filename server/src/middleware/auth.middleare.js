import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import jwt from "jsonwebtoken";
import { Admin } from "../models/admin.models.js";
import { User } from "../models/user.models.js";

const getToken = (req) => {
    const authorization = req.get("Authorization");
    const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    return req.cookies?.accessToken || bearerToken;
};

const verifyToken = (req) => {
    const token = getToken(req);
    if (!token) {
        throw new ApiError(401, "Unauthorized request");
    }

    if (!process.env.ACCESS_TOKEN_SECRET) {
        throw new ApiError(500, "Access token configuration is missing");
    }

    try {
        return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    } catch {
        throw new ApiError(401, "Invalid access token");
    }
};

export const verifyJWT = asyncHandler(async (req, _, next) => {
    const decodedToken = verifyToken(req);
    const user = await User.findById(decodedToken?._id);

    if (!user) {
        throw new ApiError(401, "Invalid access token");
    }

    req.user = user;
    next();
});

export const optionalJWT = asyncHandler(async (req, _, next) => {
    const token = getToken(req);
    if (!token) {
        return next();
    }

    const decodedToken = verifyToken(req);
    if (decodedToken?.role === "admin") {
        const admin = await Admin.findById(decodedToken._id).select("_id username");
        if (!admin) {
            throw new ApiError(401, "Invalid access token");
        }
        req.admin = admin;
    } else {
        const user = await User.findById(decodedToken?._id);
        if (!user) {
            throw new ApiError(401, "Invalid access token");
        }
        req.user = user;
    }

    next();
});

export const verifyAdminJWT = asyncHandler(async (req, _, next) => {
    const decodedToken = verifyToken(req);
    if (decodedToken?.role !== "admin" || !decodedToken?._id) {
        throw new ApiError(403, "Admin access required");
    }

    const admin = await Admin.findById(decodedToken._id).select("_id username");
    if (!admin) {
        throw new ApiError(401, "Invalid access token");
    }

    req.admin = admin;
    next();
});