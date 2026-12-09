import express from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { accountController } from "./accountController.js";

const router = express.Router();

// All account routes require Bearer token auth
router.use(authMiddleware);

// GET /v1/account/export
router.get("/export", accountController.export);

// DELETE /v1/account (schedule deletion)
router.delete("/", accountController.delete);

// POST /v1/account/cancel-deletion
router.post("/cancel-deletion", accountController.cancelDeletion);

export default router;