import { todoService } from "./TodoService.js";
import { rowToTask } from "./taskMapper.js";


export const todoController = {
  async createTodo(req, res) {
    const { title, notes, priority, dueAt, category } = req.body;
    const { userId } = req.user;
    const idempotencyKey = req.idempotencyKey;

    if (!title) {
      const error = new Error("Title is required");
      error.status = 400;
      error.code = "VALIDATION_FAILED";
      throw error;
    }

    const todo = await todoService.createTodo(userId, { title, notes, priority, dueAt, category }, idempotencyKey);
    res.status(201).json(rowToTask(todo));
  },

  async getTodoById(req, res) {
    const id = req.params.id;
    const todo = await todoService.getTodoById(id, req.user.userId);
    res.json(rowToTask(todo));
  },

  async getUserTodos(req, res) {
    const { status, due, date, q, sort, order, limit, cursor, category } = req.query;
    const todos = await todoService.getUserTodos(req.user.userId, {
      status,
      due,
      date: date || undefined,
      q,
      sort,
      order,
      limit: limit ? parseInt(limit) : 50,
      cursor,
      category,
    });
    res.json({
      data: todos.data.map(rowToTask),
      page: todos.page,
    });
  },

  async getDueTasks(req, res) {
    const { date, q, sort, order, limit, cursor, category } = req.query;
    if (!date) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_FAILED",
          message: "date query parameter is required",
          requestId: req.requestId,
        }
      });
    }
    const todos = await todoService.getDueTasks(req.user.userId, date, {
      q,
      sort,
      order,
      limit: limit ? parseInt(limit) : 50,
      cursor,
      category,
    });
    res.json({
      data: todos.data.map(rowToTask),
      page: todos.page,
    });
  },

  async getUpcomingTasks(req, res) {
    const { date, q, sort, order, limit, cursor, category } = req.query;
    if (!date) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_FAILED",
          message: "date query parameter is required",
          requestId: req.requestId,
        }
      });
    }
    const todos = await todoService.getUpcomingTasks(req.user.userId, date, {
      q,
      sort,
      order,
      limit: limit ? parseInt(limit) : 50,
      cursor,
      category,
    });
    res.json({
      data: todos.data.map(rowToTask),
      page: todos.page,
    });
  },

  async getCompletedTasks(req, res) {
    const { q, sort, order, limit, cursor, category } = req.query;
    const todos = await todoService.getCompletedTasks(req.user.userId, {
      q,
      sort,
      order,
      limit: limit ? parseInt(limit) : 50,
      cursor,
      category,
    });
    res.json({
      data: todos.data.map(rowToTask),
      page: todos.page,
    });
  },

  async updateTodo(req, res) {
    const id = req.params.id;
    const { title, notes, priority, dueAt, category, version } = req.body;

    // Check for empty body or only version sent
    const hasActualChanges = title !== undefined || notes !== undefined || priority !== undefined || dueAt !== undefined || category !== undefined;
    if (!hasActualChanges) {
      const error = new Error("At least one field to update is required");
      error.status = 400;
      error.code = "VALIDATION_FAILED";
      throw error;
    }

    const todo = await todoService.updateTodo(id, req.user.userId, { title, notes, priority, dueAt, category, version });
    res.json(rowToTask(todo));
  },

  async deleteTodo(req, res) {
    const id = req.params.id;
    await todoService.deleteTodo(id, req.user.userId);
    res.status(204).send();
  },

  async completeTodo(req, res) {
    const id = req.params.id;
    const todo = await todoService.completeTodo(id, req.user.userId);
    res.json(rowToTask(todo));
  },

  async reopenTodo(req, res) {
    const id = req.params.id;
    const todo = await todoService.reopenTodo(id, req.user.userId);
    res.json(rowToTask(todo));
  },
};