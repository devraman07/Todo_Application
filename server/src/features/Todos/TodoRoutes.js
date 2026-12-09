import express from "express";
import { todoController } from "./TodoController.js";
import { todoSummaryController } from "./TodoSummaryController.js";
import { authMiddleware } from "../../middleware/auth.js";
import { idempotencyMiddleware } from "../../middleware/idempotency.js";

const router = express.Router();

router.use(authMiddleware);

// Apply idempotency middleware ONLY to POST / (create task)
router.post("/", idempotencyMiddleware, todoController.createTodo);
router.get("/", todoController.getUserTodos);
router.get("/summary", todoSummaryController.getSummary);
router.get("/:id", todoController.getTodoById);
router.patch("/:id", todoController.updateTodo);
router.post("/:id/complete", todoController.completeTodo);
router.post("/:id/reopen", todoController.reopenTodo);
router.delete("/:id", todoController.deleteTodo);

export default router;