import express from "express";
import cors from "cors";
import userRoutes from "./features/users/userRoutes.js";
import todoRoutes from "./features/Todos/TodoRoutes.js";
import listRoutes from "./features/lists/listRoutes.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";
import { requestIdMiddleware } from "./middleware/request-id.js";

const app = express();

app.use(cors());
app.use(express.json());

// Generate and add X-Request-Id to every response
app.use(requestIdMiddleware);

app.get("/", (req, res) => {
  res.send("Todo API Running");
});

app.use("/v1/auth", userRoutes);
app.use("/v1/tasks", todoRoutes);
app.use("/v1/lists", listRoutes);

// 404 not-found handler — mounted before error handler
app.use(notFoundHandler);

// Error-handling middleware — mounted last
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});