import mongoose from "mongoose";
import { Property } from "../models/property.models.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const propertyFields = [
    "name",
    "location",
    "furnishing",
    "apartment_type",
    "water_supply",
    "floor",
    "gate_security",
    "bathroom",
    "preferred_tenant",
    "parking",
    "rent",
    "deposit",
    "contactPhone",
];

const parseNumber = (value, name, fallback) => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== "string" || value.trim() === "") {
        throw new ApiError(400, `${name} must be a non-negative number`);
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
        throw new ApiError(400, `${name} must be a non-negative number`);
    }
    return parsed;
};

export const listProperties = asyncHandler(async (req, res) => {
    const pageValue = req.query.page === undefined ? "1" : req.query.page;
    const limitValue = req.query.limit === undefined ? "20" : req.query.limit;
    if (typeof pageValue !== "string" || typeof limitValue !== "string"
        || !/^\d+$/.test(pageValue) || !/^\d+$/.test(limitValue)) {
        throw new ApiError(400, "Page and limit must be positive integers");
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new ApiError(400, "Page must be positive and limit must be between 1 and 100");
    }
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) {
        throw new ApiError(400, "Page is too large");
    }

    const minRent = parseNumber(req.query.minRent, "minRent", undefined);
    const maxRent = parseNumber(req.query.maxRent, "maxRent", undefined);
    if (minRent !== undefined && maxRent !== undefined && minRent > maxRent) {
        throw new ApiError(400, "minRent cannot be greater than maxRent");
    }

    const filter = {};
    if (typeof req.query.search === "string" && req.query.search.trim()) {
        const searchTerm = req.query.search.trim();
        if (searchTerm.length > 100) {
            throw new ApiError(400, "Search must be 100 characters or fewer");
        }
        const escapedSearch = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const searchPattern = { $regex: escapedSearch, $options: "i" };
        filter.$or = [
            { name: searchPattern },
            { location: searchPattern },
            { apartment_type: searchPattern },
        ];
    } else if (typeof req.query.location === "string" && req.query.location.trim()) {
        const locationTerm = req.query.location.trim();
        if (locationTerm.length > 100) {
            throw new ApiError(400, "Location must be 100 characters or fewer");
        }
        const escapedLocation = locationTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.location = { $regex: escapedLocation, $options: "i" };
    }
    if (minRent !== undefined || maxRent !== undefined) {
        filter.rent = {};
        if (minRent !== undefined) filter.rent.$gte = minRent;
        if (maxRent !== undefined) filter.rent.$lte = maxRent;
    }

    const [properties, total] = await Promise.all([
        Property.find(filter)
            .select("-__v -contactPhone")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        Property.countDocuments(filter),
    ]);

    res.status(200).json({
        success: true,
        message: "Properties retrieved",
        data: {
            properties,
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        },
    });
});

export const getProperty = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        throw new ApiError(400, "Invalid property ID");
    }

    const propertyQuery = Property.findById(req.params.id).select("-__v");
    if (!req.user && !req.admin) {
        propertyQuery.select("-contactPhone");
    }
    const property = await propertyQuery;
    if (!property) {
        throw new ApiError(404, "Property not found");
    }

    res.status(200).json({
        success: true,
        message: "Property retrieved",
        data: property,
    });
});

export const createProperty = asyncHandler(async (req, res) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        throw new ApiError(400, "A property object is required");
    }

    const propertyData = Object.fromEntries(
        propertyFields
            .filter((field) => Object.hasOwn(req.body, field))
            .map((field) => [field, req.body[field]]),
    );
    if (typeof propertyData.contactPhone !== "string"
        || !/^[+()\d.\-\s]{7,24}$/.test(propertyData.contactPhone)
        || propertyData.contactPhone.replace(/\D/g, "").length < 7
        || propertyData.contactPhone.replace(/\D/g, "").length > 15) {
        throw new ApiError(400, "A valid property contact phone number is required");
    }

    const property = await Property.create({
        ...propertyData,
        madeby: req.admin._id,
    });

    res.status(201).json({
        success: true,
        message: "Property created",
        data: property,
    });
});

export const updatePropertyContact = asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        throw new ApiError(400, "Invalid property ID");
    }

    const contactPhone = req.body?.contactPhone;
    if (typeof contactPhone !== "string"
        || !/^[+()\d.\-\s]{7,24}$/.test(contactPhone)
        || contactPhone.replace(/\D/g, "").length < 7
        || contactPhone.replace(/\D/g, "").length > 15) {
        throw new ApiError(400, "A valid property contact phone number is required");
    }

    const property = await Property.findOneAndUpdate(
        { _id: req.params.id, madeby: req.admin._id },
        { $set: { contactPhone: contactPhone.trim() } },
        { new: true, runValidators: true },
    ).select("-__v");

    if (!property) {
        throw new ApiError(404, "Property not found for this admin");
    }

    res.status(200).json({
        success: true,
        message: "Property contact updated",
        data: property,
    });
});
