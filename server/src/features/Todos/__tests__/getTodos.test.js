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

describe('GET /v1/tasks (list todos)', () => {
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

  const mockTodos = [
    {
      id: 'task-1',
      title: 'Task 1',
      notes: 'Notes 1',
      priority: 3,
      category: 'personal',
      dueAt: new Date().toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      version: 1,
      userId: mockUser.id,
    },
    {
      id: 'task-2',
      title: 'Task 2',
      notes: 'Notes 2',
      priority: 5,
      category: 'work',
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      version: 1,
      userId: mockUser.id,
    },
  ];

  const mockPagination = {
    limit: 50,
    hasMore: false,
    nextCursor: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return paginated list of todos', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    const response = await request(app)
      .get('/v1/tasks')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(response.body).toHaveProperty('page');
    expect(response.body.data).toHaveLength(2);
    expect(response.body.page).toHaveProperty('limit', 50);
    expect(response.body.page).toHaveProperty('hasMore', false);
  });

  it('should filter by status (open, completed, all)', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    await request(app)
      .get('/v1/tasks?status=open')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ status: 'open' })
    );
  });

  it('should filter by due (today, overdue, upcoming, none)', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    await request(app)
      .get('/v1/tasks?due=overdue')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ due: 'overdue' })
    );
  });

  it('should search by query', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    await request(app)
      .get('/v1/tasks?q=test')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ q: 'test' })
    );
  });

  it('should sort by field', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    await request(app)
      .get('/v1/tasks?sort=priority&order=desc')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ sort: 'priority', order: 'desc' })
    );
  });

  it('should handle pagination with limit and cursor', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: { ...mockPagination, hasMore: true, nextCursor: 'cursor-123' },
    });

    await request(app)
      .get('/v1/tasks?limit=10&cursor=cursor-123')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ limit: 10, cursor: 'cursor-123' })
    );
  });

  it('should filter by category', async () => {
    todoService.getUserTodos.mockResolvedValue({
      data: mockTodos,
      page: mockPagination,
    });

    await request(app)
      .get('/v1/tasks?category=work')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getUserTodos).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({ category: 'work' })
    );
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .get('/v1/tasks')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});

describe('GET /v1/tasks/due (get due tasks)', () => {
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

  const mockTodos = [
    {
      id: 'task-1',
      title: 'Overdue Task',
      priority: 5,
      category: 'work',
      dueAt: new Date(Date.now() - 86400000).toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      version: 1,
      userId: mockUser.id,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return due tasks for a specific date', async () => {
    todoService.getDueTasks.mockResolvedValue({
      data: mockTodos,
      page: { limit: 50, hasMore: false, nextCursor: null },
    });

    const date = '2025-01-15';
    const response = await request(app)
      .get(`/v1/tasks/due?date=${date}`)
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(response.body.data).toHaveLength(1);
    expect(todoService.getDueTasks).toHaveBeenCalledWith(
      mockUser.id,
      date,
      expect.any(Object)
    );
  });

  it('should return 400 when date parameter is missing', async () => {
    const response = await request(app)
      .get('/v1/tasks/due')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('date query parameter is required');
  });

  it('should support query, sort, order, limit, cursor, category filters', async () => {
    todoService.getDueTasks.mockResolvedValue({
      data: mockTodos,
      page: { limit: 10, hasMore: false, nextCursor: null },
    });

    await request(app)
      .get('/v1/tasks/due?date=2025-01-15&q=overdue&sort=dueAt&order=asc&limit=10&category=work')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getDueTasks).toHaveBeenCalledWith(
      mockUser.id,
      '2025-01-15',
      expect.objectContaining({
        q: 'overdue',
        sort: 'dueAt',
        order: 'asc',
        limit: 10,
        category: 'work',
      })
    );
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .get('/v1/tasks/due?date=2025-01-15')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});

describe('GET /v1/tasks/upcoming (get upcoming tasks)', () => {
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

  const mockTodos = [
    {
      id: 'task-1',
      title: 'Upcoming Task',
      priority: 3,
      category: 'personal',
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      version: 1,
      userId: mockUser.id,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return upcoming tasks for a specific date', async () => {
    todoService.getUpcomingTasks.mockResolvedValue({
      data: mockTodos,
      page: { limit: 50, hasMore: false, nextCursor: null },
    });

    const date = '2025-01-15';
    const response = await request(app)
      .get(`/v1/tasks/upcoming?date=${date}`)
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(response.body.data).toHaveLength(1);
    expect(todoService.getUpcomingTasks).toHaveBeenCalledWith(
      mockUser.id,
      date,
      expect.any(Object)
    );
  });

  it('should return 400 when date parameter is missing', async () => {
    const response = await request(app)
      .get('/v1/tasks/upcoming')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('date query parameter is required');
  });
});

describe('GET /v1/tasks/completed (get completed tasks)', () => {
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

  const mockTodos = [
    {
      id: 'task-1',
      title: 'Completed Task',
      priority: 3,
      category: 'personal',
      dueAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      version: 1,
      userId: mockUser.id,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return completed tasks', async () => {
    todoService.getCompletedTasks.mockResolvedValue({
      data: mockTodos,
      page: { limit: 50, hasMore: false, nextCursor: null },
    });

    const response = await request(app)
      .get('/v1/tasks/completed')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toHaveProperty('completedAt');
  });

  it('should support query, sort, order, limit, cursor, category filters', async () => {
    todoService.getCompletedTasks.mockResolvedValue({
      data: mockTodos,
      page: { limit: 10, hasMore: false, nextCursor: null },
    });

    await request(app)
      .get('/v1/tasks/completed?q=completed&sort=completedAt&order=desc&limit=10')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(todoService.getCompletedTasks).toHaveBeenCalledWith(
      mockUser.id,
      expect.objectContaining({
        q: 'completed',
        sort: 'completedAt',
        order: 'desc',
        limit: 10,
      })
    );
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .get('/v1/tasks/completed')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});

describe('GET /v1/tasks/:id (get todo by ID)', () => {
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
    title: 'Test Task',
    priority: 3,
    category: 'personal',
    dueAt: new Date().toISOString(),
    completedAt: null,
    createdAt: new Date().toISOString(),
    version: 1,
    userId: mockUser.id,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return todo by ID', async () => {
    todoService.getTodoById.mockResolvedValue(mockTodo);

    const response = await request(app)
      .get('/v1/tasks/task-123')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('id', 'task-123');
    expect(response.body).toHaveProperty('title', 'Test Task');
  });

  it('should return 404 when todo not found', async () => {
    const error = new Error('Todo not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    todoService.getTodoById.mockRejectedValue(error);

    const response = await request(app)
      .get('/v1/tasks/non-existent-id')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(404);

    expect(response.body.error).toHaveProperty('code', 'NOT_FOUND');
  });

  it('should return 401 without token', async () => {
    const response = await request(app)
      .get('/v1/tasks/task-123')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});