import { todoService } from "./TodoService.js";
import { CODES } from "../../errors/codes.js";

export const todoController = {
  async createTodo(req, res) {
    const { title, notes, priority, dueDate, listId } = req.body;

    if (!title) {
      const error = new Error("Title is required");
      error.status = 400;
      error.code = "VALIDATION_FAILED";
      throw error;
    }
    const todo = await todoService.createTodo(req.user.userId, { title, notes, priority, dueDate, listId });
    res.status(201).json({ success: true, data: todo });
  },

  async getTodoById(req, res) {
    const id = req.params.id;
    const todo = await todoService.getTodoById(id, req.user.userId);
    res.json({ success: true, data: todo });
  },

  async getUserTodos(req, res) {
    const { status, due, date, q, sort, order, limit, cursor } = req.query;
    const todos = await todoService.getUserTodos(req.user.userId, {
      status,
      due,
      date: date || undefined,
      q,
      sort,
      order,
      limit: limit ? parseInt(limit) : 50,
      cursor,
    });
    res.json({ success: true, data: todos.data, page: todos.page });
  },

  async updateTodo(req, res) {
    const id = req.params.id;
    const { title, notes, priority, dueDate, listId, version } = req.body;

    // Check for empty body or only version sent
    const hasActualChanges = title !== undefined || notes !== undefined || priority !== undefined || dueDate !== undefined || listId !== undefined;
    if (!hasActualChanges) {
      const error = new Error("At least one field to update is required");
      error.status = 400;
      error.code = "VALIDATION_FAILED";
      throw error;
    }

    const todo = await todoService.updateTodo(id, req.user.userId, { title, notes, priority, dueDate, listId, version });
    res.json({ success: true, data: todo });
  },

  async deleteTodo(req, res) {
    const id = req.params.id;
    await todoService.deleteTodo(id, req.user.userId);
    res.status(204).json({ success: true });
  },

  async completeTodo(req, res) {
    const id = req.params.id;
    const todo = await todoService.completeTodo(id, req.user.userId);
    res.json({ success: true, data: todo });
  },

  async reopenTodo(req, res) {
    const id = req.params.id;
    const todo = await todoService.reopenTodo(id, req.user.userId);
    res.json({ success: true, data: todo });
  },
};