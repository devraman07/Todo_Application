import express from "express";
import { userController } from "./userController.js";

const router = express.Router();

// POST /v1/auth/register - Public
router.post("/register", userController.register);

// POST /v1/auth/login - Public
router.post("/login", userController.login);

// POST /v1/auth/refresh - Refresh cookie auth
router.post("/refresh", userController.refresh);

// POST /v1/auth/logout - Refresh cookie auth (optional)
router.post("/logout", userController.logout);

// GET /v1/auth/me - Bearer token auth
router.get("/me", userController.me);

export default router;