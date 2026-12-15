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
import config from "./config/index.js";
import { setupSwagger } from "./config/swagger.js";

const app = express();


app.use(cors({
  origin: config.app.allowedOrigins,
  credentials: true,
}));
app.use(helmet());
app.use(express.json());
app.use(cookieParser());


const limiter = rateLimit;


// Skip rate limiting in test environment; also controlled via config flag
if (!config.app.enableRateLimit) {
  // No rate limiting anywhere
} else {
  app.use('/v1/', limiter({ windowMs: 15 * 60 * 1000, max: 100 }));

  const authLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 5 });
  app.use('/v1/auth', authLimiter);

  const refreshLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 10 });
  app.use('/v1/auth/refresh', refreshLimiter);
}


app.use(requestIdMiddleware);

app.get("/", (req, res) => {
  res.send("Todo API Running");
});

app.get("/health/live", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/health/ready", async (req, res, next) => {
  try {
    const { db } = await import("./db/index.js");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`SELECT 1`);
    res.status(200).json({ status: "ok", database: "ok" });
  } catch (error) {
    res.status(503).json({ status: "unavailable", database: "unreachable" });
  }
});

app.use("/v1/auth", userRoutes);
app.use("/v1/tasks", todoRoutes);
app.use("/v1/account", accountRoutes);

// Setup Swagger documentation - must be mounted before error handlers
setupSwagger(app);

app.use(notFoundHandler);


app.use(errorHandler);

const PORT = config.app.port;

if (config.app.startServer) {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Swagger documentation available at http://localhost:${PORT}/api-docs`);
  });
}

export default app;