import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../../server.js';

vi.mock('../../../features/Todos/TodoService.js', () => ({
  todoService: {
    createTodo: vi.fn(),
    getTodoById: vi.fn(),
    getUserTodos: vi.fn(),
    getDueTasks: vi.fn(),
    getUpcomingTasks: vi.fn(),
    getCompletedTasks: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
    completeTodo: vi.fn(),
    reopenTodo: vi.fn(),
  },
}));

vi.mock('../../../features/users/userService.js', () => ({
  userService: {
    getUserById: vi.fn(),
  },
}));

import { todoService } from '../../../features/Todos/TodoService.js';

describe('POST /v1/tasks/:id/complete (complete todo)', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const validToken = jwt.sign(
    { sub: mockUser.id, email: mockUser.email },
    'test-secret-key-for-testing-only',
    { expiresIn: '15m' }
  );

  const mockCompletedTodo = {
    id: 'task-123',
    title: 'Test Task',
    priority: 3,
    category: 'personal',
    dueAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    version: 2,
    userId: mockUser.id,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should complete a todo successfully', async () => {
    todoService.completeTodo.mockResolvedValue(mockCompletedTodo);

    const response = await request(app)
      .post('/v1/tasks/task-123/complete')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('id', 'task-123');
    expect(response.body).toHaveProperty('completedAt');
    expect(response.body.completedAt).not.toBeNull();
    expect(todoService.completeTodo).toHaveBeenCalledWith('task-123', mockUser.id);
  });

  it('should return 404 when todo not found', async () => {
    const error = new Error('Todo not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    todoService.completeTodo.mockRejectedValue(error);

    const response = await request(app)
      .post('/v1/tasks/non-existent-id/complete')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(404);

    expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .post('/v1/tasks/task-123/complete')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});

describe('POST /v1/tasks/:id/reopen (reopen todo)', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const validToken = jwt.sign(
    { sub: mockUser.id, email: mockUser.email },
    'test-secret-key-for-testing-only',
    { expiresIn: '15m' }
  );

  const mockReopenedTodo = {
    id: 'task-123',
    title: 'Test Task',
    priority: 3,
    category: 'personal',
    dueAt: new Date().toISOString(),
    completedAt: null,
    createdAt: new Date().toISOString(),
    version: 3,
    userId: mockUser.id,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should reopen a completed todo successfully', async () => {
    todoService.reopenTodo.mockResolvedValue(mockReopenedTodo);

    const response = await request(app)
      .post('/v1/tasks/task-123/reopen')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('id', 'task-123');
    expect(response.body).toHaveProperty('completedAt', null);
    expect(todoService.reopenTodo).toHaveBeenCalledWith('task-123', mockUser.id);
  });

  it('should return 404 when todo not found', async () => {
    const error = new Error('Todo not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    todoService.reopenTodo.mockRejectedValue(error);

    const response = await request(app)
      .post('/v1/tasks/non-existent-id/reopen')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(404);

    expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .post('/v1/tasks/task-123/reopen')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});

describe('DELETE /v1/tasks/:id (delete todo)', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const validToken = jwt.sign(
    { sub: mockUser.id, email: mockUser.email },
    'test-secret-key-for-testing-only',
    { expiresIn: '15m' }
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should delete a todo successfully', async () => {
    todoService.deleteTodo.mockResolvedValue(undefined);

    const response = await request(app)
      .delete('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(204);

    expect(response.status).toBe(204);
    expect(todoService.deleteTodo).toHaveBeenCalledWith('task-123', mockUser.id);
  });

  it('should return 404 when todo not found', async () => {
    const error = new Error('Todo not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    todoService.deleteTodo.mockRejectedValue(error);

    const response = await request(app)
      .delete('/v1/tasks/non-existent-id')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(404);

    expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .delete('/v1/tasks/task-123')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});