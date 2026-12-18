import { Router } from "express";
import {
    createProperty,
    getProperty,
    listProperties,
    updatePropertyContact,
} from "../controller/property.controller.js";
import { optionalJWT, verifyAdminJWT } from "../middleware/auth.middleare.js";

const router = Router();

router.get("/", listProperties);
router.get("/:id", optionalJWT, getProperty);
router.post("/", verifyAdminJWT, createProperty);
router.patch("/:id/contact", verifyAdminJWT, updatePropertyContact);

export default router;
