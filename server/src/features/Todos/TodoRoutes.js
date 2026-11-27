import express from "express";
import { todoController } from "./TodoController.js";
import { authMiddleware } from "../../middleware/auth.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/", authMiddleware, todoController.createTodo);
router.get("/", todoController.getUserTodos);
router.get("/:id", todoController.getTodoById);
router.put("/:id", todoController.updateTodo);
router.delete("/:id", todoController.deleteTodo);

export default router;