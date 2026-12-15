import express from "express";
import rateLimit from "express-rate-limit";
import { authMiddleware, refreshAuthMiddleware } from "../../middleware/auth.js";
import { userController } from "./userController.js";
import { ipKeyGenerator } from "express-rate-limit";
import config from "../../config/index.js";

const router = express.Router();

// Rate limiter for login: 6 failed attempts per email, then 429
// Skip when disabled in config
const loginRateLimiter = config.app.enableRateLimit && config.NODE_ENV === 'test'
  ? (req, res, next) => next() // no-op in test
  : config.app.enableRateLimit
    ? rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 6, // limit each email to 6 requests per windowMs
      keyGenerator: (req) => {
        const key = req.body?.email?.toLowerCase() || ipKeyGenerator(req);
        return key;
      },
      handler: (req, res) => {
        res.setHeader("Retry-After", Math.ceil(15 * 60)); // seconds until window reset
        res.status(429).json({
          error: {
            code: "RATE_LIMITED",
            message: "Too many failed login attempts. Please try again later.",
            requestId: req.requestId,
          },
        });
      },
      standardHeaders: true,
      legacyHeaders: false,
    });

// POST /v1/auth/register - Public
router.post("/register", userController.register);

// POST /v1/auth/login - Public with rate limiting
router.post("/login", loginRateLimiter, userController.login);

// POST /v1/auth/refresh - Refresh cookie auth
router.post("/refresh", refreshAuthMiddleware, userController.refresh);

// POST /v1/auth/logout - Refresh cookie auth (optional)
router.post("/logout", userController.logout);

// GET /v1/auth/me - Bearer token auth
router.get("/me", authMiddleware, userController.me);

export default router;