import { Router } from "express";
import {
    loginUser,
    logoutUser,
    refreshUserSession,
    registerUser,
} from "../controller/user-auth.controller.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/refresh", refreshUserSession);
router.post("/logout", logoutUser);

export default router;
