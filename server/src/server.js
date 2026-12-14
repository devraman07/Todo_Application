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
import { setupSwagger } from "./config/swagger.js";

const app = express();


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


const limiter = rateLimit;


// Skip rate limiting in test environment
if (process.env.NODE_ENV !== 'test') {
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

// Setup Swagger documentation - must be mounted before error handlers
setupSwagger(app);

app.use(notFoundHandler);


app.use(errorHandler);

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Swagger documentation available at http://localhost:${PORT}/api-docs`);
  });
}

export default app;