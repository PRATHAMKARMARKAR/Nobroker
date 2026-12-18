import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import { fileURLToPath } from "node:url"
import { ApiError } from "./utils/ApiError.js"

const app = express()

const allowedOrigins = new Set([
    "https://nobroker-weld.vercel.app",
    ...(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
            return callback(null, true);
        }
        return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true
}))

app.use(express.json({limit: "16kb"}))
app.use(express.urlencoded({extended: true, limit: "16kb"}))
app.use(express.static(fileURLToPath(new URL("../../client/dist", import.meta.url))))
app.use(express.static("public"))
app.use(cookieParser())


//routes import
import healthcheckRouter from "./route/healthcheck.route.js"
import adminAuthRouter from "./route/admin-auth.route.js"
import userAuthRouter from "./route/user-auth.route.js"
import propertyRouter from "./route/property.route.js"
//routes declaration
app.use("/api/v1/healthcheck", healthcheckRouter)
app.use("/api/v1/admin/auth", adminAuthRouter)
app.use("/api/v1/users/auth", userAuthRouter)
app.use("/api/v1/properties", propertyRouter)

app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err)
    }

    let statusCode = err instanceof ApiError ? err.statusCode : err.status || 500
    let message = err instanceof ApiError ? err.message : "Internal server error"

    if (err?.type === "entity.parse.failed") {
        statusCode = 400
        message = "Invalid JSON request body"
    } else if (err?.code === 11000) {
        statusCode = 409
        message = "A record with that unique value already exists"
    } else if (err?.name === "ValidationError" || err?.name === "CastError") {
        statusCode = 400
        message = err.message
    }

    if (statusCode >= 500) {
        console.error(err)
    }

    res.status(statusCode).json({
        success: false,
        message,
        errors: err instanceof ApiError ? err.errors : [],
    })
})

// http://localhost:8000/api/v1/users/register

export { app }