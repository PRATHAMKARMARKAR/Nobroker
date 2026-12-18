import {ApiResponse} from "../utils/ApiResponse.js"
import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiError.js"

const healthcheck = asyncHandler(async (req, res) => {
    res.status(200).json({
        success: true,
        message: "OK"
    });
});

export {
    healthcheck
    }