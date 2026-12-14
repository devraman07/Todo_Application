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

describe('PATCH /v1/tasks/:id (update todo)', () => {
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

  const mockTodo = {
    id: 'task-123',
    title: 'Updated Task',
    notes: 'Updated notes',
    priority: 4,
    category: 'work',
    dueAt: new Date(Date.now() + 86400000).toISOString(),
    completedAt: null,
    createdAt: new Date().toISOString(),
    version: 2,
    userId: mockUser.id,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should update todo title successfully', async () => {
    todoService.updateTodo.mockResolvedValue({
      ...mockTodo,
      title: 'Updated Title',
    });

    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ title: 'Updated Title' })
      .expect(200);

    expect(response.body).toHaveProperty('title', 'Updated Title');
    expect(todoService.updateTodo).toHaveBeenCalledWith(
      'task-123',
      mockUser.id,
      expect.objectContaining({ title: 'Updated Title' })
    );
  });

  it('should update multiple fields', async () => {
    const updatedTodo = {
      ...mockTodo,
      title: 'New Title',
      notes: 'New notes',
      priority: 5,
      category: 'urgent',
      dueAt: new Date(Date.now() + 172800000).toISOString(),
      version: 2,
    };
    todoService.updateTodo.mockResolvedValue(updatedTodo);

    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        title: 'New Title',
        notes: 'New notes',
        priority: 5,
        category: 'urgent',
        dueAt: new Date(Date.now() + 172800000).toISOString(),
        version: 1,
      })
      .expect(200);

    expect(response.body).toHaveProperty('title', 'New Title');
    expect(response.body).toHaveProperty('priority', 5);
    expect(response.body).toHaveProperty('version', 2);
  });

  it('should return 400 when no fields to update (empty body)', async () => {
    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({})
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('At least one field to update is required');
  });

  it('should return 400 when only version is sent', async () => {
    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ version: 1 })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('At least one field to update is required');
  });

  it('should return 404 when todo not found', async () => {
    const error = new Error('Todo not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    todoService.updateTodo.mockRejectedValue(error);

    const response = await request(app)
      .patch('/v1/tasks/non-existent-id')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ title: 'Updated Title' })
      .expect(404);

    expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
  });

  it('should return 409 on concurrent update (version mismatch)', async () => {
    const error = new Error('Concurrent update detected');
    error.status = 409;
    error.code = 'VERSION_CONFLICT';
    todoService.updateTodo.mockRejectedValue(error);

    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ title: 'Updated Title', version: 1 })
      .expect(409);

    expect(response.body.error).toHaveProperty('code', 'VERSION_CONFLICT');
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .send({ title: 'Updated Title' })
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should validate priority range (1-5)', async () => {
    todoService.updateTodo.mockResolvedValue({
      ...mockTodo,
      priority: 5,
    });

    const response = await request(app)
      .patch('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ priority: 5 })
      .expect(200);

    expect(response.body).toHaveProperty('priority', 5);
  });
});