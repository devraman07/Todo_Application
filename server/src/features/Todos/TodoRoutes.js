import express from "express";
import { todoController } from "./TodoController.js";
import { authMiddleware } from "../../middleware/auth.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/", authMiddleware, todoController.createTodo);
router.get("/", todoController.getUserTodos);
router.get("/:id", todoController.getTodoById);
router.patch("/:id", todoController.updateTodo);
router.post("/:id/complete", authMiddleware, todoController.completeTodo);
router.post("/:id/reopen", authMiddleware, todoController.reopenTodo);
router.delete("/:id", authMiddleware, todoController.deleteTodo);

export default router;