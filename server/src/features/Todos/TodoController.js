import { todoService } from "./TodoService.js";

export const todoController = {
  async createTodo(req, res) {
    try {
      const { title, notes, priority, dueDate, listId } = req.body;

      if (!title) {
        return res.status(400).json({ success: false, message: "Title is required" });
      }
      const todo = await todoService.createTodo(req.user.userId, { title, notes, priority, dueDate, listId });
      res.status(201).json({ success: true, data: todo });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  },

  async getTodoById(req, res) {
    try {
      const id = req.params.id;
      const todo = await todoService.getTodoById(id, req.user.userId);
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  async getUserTodos(req, res) {
    try {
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
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateTodo(req, res) {
    try {
      const id = req.params.id;
      const { title, notes, priority, dueDate, listId, version } = req.body;

      // Check for empty body or only version sent
      const hasActualChanges = title !== undefined || notes !== undefined || priority !== undefined || dueDate !== undefined || listId !== undefined;
      if (!hasActualChanges) {
        return res.status(400).json({ success: false, message: "At least one field to update is required" });
      }

      const todo = await todoService.updateTodo(id, req.user.userId, { title, notes, priority, dueDate, listId, version });
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  },

  async deleteTodo(req, res) {
    try {
      const id = req.params.id;
      await todoService.deleteTodo(id, req.user.userId);
      res.status(204).json({ success: true });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  async completeTodo(req, res) {
    try {
      const id = req.params.id;
      const todo = await todoService.completeTodo(id, req.user.userId);
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  async reopenTodo(req, res) {
    try {
      const id = req.params.id;
      const todo = await todoService.reopenTodo(id, req.user.userId);
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },
};