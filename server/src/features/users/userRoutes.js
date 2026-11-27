import express from "express";
import { userController } from "./userController.js";
import { authMiddleware } from "../../middleware/auth.js";

const router = express.Router();

// Public routes
router.post(
  "/register",
  (req, res, next) => {
    console.log("🔥 REGISTER ROUTE HIT" , req.body);
    next();
  },
  userController.register,
);
router.post("/login", userController.login);

// Protected routes
router.get("/profile", authMiddleware, userController.getProfile);
router.get("/", authMiddleware, userController.getAllUsers);
router.delete("/:id", authMiddleware, userController.deleteUser);

export default router;
