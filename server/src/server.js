import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import userRoutes from "./features/users/userRoutes.js";
import todoRoutes from "./features/Todos/TodoRoutes.js";
import accountRoutes from "./features/auth/accountRoutes.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";
import { requestIdMiddleware } from "./middleware/request-id.js";

const app = express();

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Generate and add X-Request-Id to every response
app.use(requestIdMiddleware);

app.get("/", (req, res) => {
  res.send("Todo API Running");
});

// Health check endpoints per backend API contract
app.get("/health/live", (req, res) => {
  res.status(200).json({ status: "live" });
});

app.get("/health/ready", async (req, res, next) => {
  try {
    const { db } = await import("./db/index.js");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`SELECT 1`);
    res.status(200).json({ status: "ready" });
  } catch (error) {
    res.status(503).json({ status: "unhealthy", error: error.message });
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