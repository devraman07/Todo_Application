import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import userRoutes from "./features/users/userRoutes.js";
import todoRoutes from "./features/Todos/TodoRoutes.js";
import accountRoutes from "./features/auth/accountRoutes.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import rateLimit from "express-rate-limit";
import config from "./config/env.js";

const app = express();

// Validate JWT_SECRET at startup (using config module)
if (!config.JWT_SECRET) {
  console.error('ERROR: JWT_SECRET environment variable is not set');
  process.exit(1);
}

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));
app.use(helmet());
app.use(express.json());
app.use(cookieParser());

// Rate limiting middleware
const limiter = rateLimit;

// General API rate limit: 100 requests per 15 minutes
app.use('/v1/', limiter({ windowMs: 15 * 60 * 1000, max: 100 }));

// Stricter rate limits for auth endpoints
const authLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 5 });
app.use('/v1/auth', authLimiter);

// Even stricter rate limit for refresh endpoint
const refreshLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 10 });
app.use('/v1/auth/refresh', refreshLimiter);

// Generate and add X-Request-Id to every response
app.use(requestIdMiddleware);

app.get("/", (req, res) => {
  res.send("Todo API Running");
});

// Health check endpoints per backend API contract
app.get("/health/live", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/health/ready", async (req, res, next) => {
  try {
    const db = await import("./db/index.js");
    const { sql } = await import("drizzle-orm");
    await db.default.execute(sql`SELECT 1`);
    res.status(200).json({ status: "ok", database: "ok" });
  } catch (error) {
    res.status(503).json({ status: "unavailable", database: "unreachable" });
  }
});

app.use("/v1/auth", userRoutes);
app.use("/v1/tasks", todoRoutes);
app.use("/v1/account", accountRoutes);

// 404 not-found handler — mounted before error handler
app.use(notFoundHandler);

// Error-handling middleware — mounted last
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

export default app;