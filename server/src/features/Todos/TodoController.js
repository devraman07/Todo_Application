import { todoService } from "./TodoService.js";

export const todoController = {
  async createTodo(req, res) {
    try {
      const { name, description, category, priority } = req.body;
      
      if (!name) {
        return res.status(400).json({ success: false, message: "Name is required" });
      }
      const todo = await todoService.createTodo(req.user.userId, { name, description, category, priority });
      res.status(201).json({ success: true, data: todo });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  },

  async getTodoById(req, res) {
    try {
      const id = parseInt(req.params.id);
      const todo = await todoService.getTodoById(id, req.user.userId);
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  async getUserTodos(req, res) {
    try {
      const { category, priority, limit, offset } = req.query;
      const todos = await todoService.getUserTodos(req.user.userId, {
        category,
        priority,
        limit: limit ? parseInt(limit) : 50,
        offset: offset ? parseInt(offset) : 0,
      });
      res.json({ success: true, data: todos });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateTodo(req, res) {
    try {
      const id = parseInt(req.params.id);
      const { name, description, category, priority } = req.body;
      const todo = await todoService.updateTodo(id, req.user.userId, { name, description, category, priority });
      res.json({ success: true, data: todo });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  },

  async deleteTodo(req, res) {
    try {
      const id = parseInt(req.params.id);
      await todoService.deleteTodo(id, req.user.userId);
      res.json({ success: true, message: "Todo deleted successfully" });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  },
};