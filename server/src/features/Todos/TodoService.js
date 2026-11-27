import { todoRepository } from "./TodoRepository.js";

export const todoService = {
  async createTodo(userId, todoData) {
    const todo = await todoRepository.create({ ...todoData, createdBy: userId });
    return todo;
  },

  async getTodoById(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.createdBy !== userId) {
      throw new Error("Unauthorized");
    }
    return todo;
  },

  async getUserTodos(userId, filters = {}) {
    return await todoRepository.findByUserId(userId, filters);
  },

  async getAllTodos(filters = {}) {
    return await todoRepository.findAll(filters);
  },

  async updateTodo(id, userId, todoData) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.createdBy !== userId) {
      throw new Error("Unauthorized");
    }
    return await todoRepository.update(id, todoData);
  },

  async deleteTodo(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.createdBy !== userId) {
      throw new Error("Unauthorized");
    }
    return await todoRepository.delete(id);
  },
};