/**
 * Tasks API functions
 */

import { apiRequest } from '../../lib/api-client.js';
import {
  taskSchema,
  taskWithStatusSchema,
  tasksResponseSchema,
  createTaskSchema,
  updateTaskSchema,
  completeTaskSchema,
  reopenTaskSchema,
} from './schemas.js';

/**
 * Generate a UUID v4 for idempotency keys (browser compatible)
 */
function generateIdempotencyKey() {
  return crypto.randomUUID();
}

/**
 * Convert backend task (with completedAt) to UI task (with status)
 */
function taskWithStatus(task) {
  return {
    ...task,
    status: task.completedAt ? 'completed' : 'open',
  };
}

/**
 * Convert array of backend tasks to UI tasks
 */
function tasksWithStatus(tasks) {
  return tasks.map(taskWithStatus);
}

/**
 * Fetch tasks with cursor pagination and filters
 * GET /v1/tasks?category=&status=&due=&date=&q=&sort=&order=&limit=&cursor=
 * Returns: { data: Task[], page: { limit, hasMore, nextCursor } }
 */
export async function fetchTasks(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });

  const response = await apiRequest(`/v1/tasks?${params.toString()}`);
  const parsed = tasksResponseSchema.parse(response);

  // Add computed status field for UI convenience
  return {
    ...parsed,
    data: tasksWithStatus(parsed.data),
  };
}

/**
 * Fetch a single task by ID
 * GET /v1/tasks/:taskId
 * Returns: Task (flat object, not wrapped in { data: ... })
 */
export async function fetchTask(taskId) {
  const response = await apiRequest(`/v1/tasks/${taskId}`);
  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Create a new task
 * POST /v1/tasks
 * Body: { title, notes?, priority?, dueDate? }
 * Idempotency-Key header is also sent
 * Returns: Task (flat object, not wrapped in { data: ... })
 */
export async function createTask(data) {
  const idempotencyKey = generateIdempotencyKey();
  const validated = createTaskSchema.parse(data);

  const response = await apiRequest('/v1/tasks', {
    method: 'POST',
    body: validated,
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
  });

  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Update a task
 * PATCH /v1/tasks/:taskId
 * Body: { title?, notes?, priority?, dueDate?, version? }
 * Returns: Task (flat object, not wrapped in { data: ... })
 * 409 Conflict if version mismatch - handled in UI with ChangedElsewhereDialog
 */
export async function updateTask(taskId, data) {
  const validated = updateTaskSchema.parse(data);

  const response = await apiRequest(`/v1/tasks/${taskId}`, {
    method: 'PATCH',
    body: validated,
  });

  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Update a task with version checking for optimistic locking
 * PATCH /v1/tasks/:taskId
 * Body: { title?, notes?, priority?, dueDate?, category?, version }
 * Throws ApiError with isConflict=true on 409
 */
export async function updateTaskWithVersion(taskId, data) {
  const validated = updateTaskSchema.parse({ ...data, version: data.version ?? 0 });

  const response = await apiRequest(`/v1/tasks/${taskId}`, {
    method: 'PATCH',
    body: validated,
  });

  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Complete a task (mark as done)
 * POST /v1/tasks/:taskId/complete
 * Body: { version }
 * Returns: Task (flat object, not wrapped in { data: ... })
 */
export async function completeTask(taskId, version) {
  const validated = completeTaskSchema.parse({ version });

  const response = await apiRequest(`/v1/tasks/${taskId}/complete`, {
    method: 'POST',
    body: validated,
  });

  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Reopen a task (mark as open)
 * POST /v1/tasks/:taskId/reopen
 * Body: { version }
 * Returns: Task (flat object, not wrapped in { data: ... })
 */
export async function reopenTask(taskId, version) {
  const validated = reopenTaskSchema.parse({ version });

  const response = await apiRequest(`/v1/tasks/${taskId}/reopen`, {
    method: 'POST',
    body: validated,
  });

  const task = taskSchema.parse(response);
  return taskWithStatus(task);
}

/**
 * Delete a task
 * DELETE /v1/tasks/:taskId
 * Returns: 204 No Content
 */
export async function deleteTask(taskId) {
  await apiRequest(`/v1/tasks/${taskId}`, {
    method: 'DELETE',
  });
}

/**
 * Fetch task summary (open counts by category)
 * GET /v1/tasks/summary
 * Returns: { openTotal: number, categories: Array<{ category: string, openCount: number, completedCount: number }> }
 */
export async function fetchTaskSummary() {
  return await apiRequest('/v1/tasks/summary');
}

/**
 * Search tasks with full-text search
 * GET /v1/tasks?q=&cursor=&limit=
 * Returns: { data: Task[], page: { limit, hasMore, nextCursor } }
 */
export async function searchTasks(query, cursor, limit = 50) {
  const params = new URLSearchParams();
  params.set('q', query);
  if (cursor) params.set('cursor', cursor);
  params.set('limit', String(limit));

  const response = await apiRequest(`/v1/tasks?${params.toString()}`);
  const parsed = tasksResponseSchema.parse(response);

  return {
    ...parsed,
    data: tasksWithStatus(parsed.data),
  };
}