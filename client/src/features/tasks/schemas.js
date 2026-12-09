/**
 * Zod schemas for tasks feature matching backend validation
 */

import { z } from 'zod';

/**
 * Task schema
 * Matches backend: id, category, title, notes, priority, dueDate, completedAt, createdAt, updatedAt, version
 * Note: Backend uses completedAt (ISO timestamp or null) instead of status enum
 * Note: Backend does NOT include position field
 */
export const taskSchema = z.object({
  id: z.string().uuid(),
  category: z.enum(['work', 'personal', 'shopping', 'health', 'errands', 'other']),
  title: z.string(),
  notes: z.string().nullable(),
  priority: z.number().int().min(0).max(2),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), // YYYY-MM-DD format
  completedAt: z.string().datetime().nullable(), // ISO timestamp when completed, null when open
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  version: z.number().int().positive(),
});

/**
 * Derived status from completedAt for UI convenience
 * Not part of the backend schema - computed client-side
 */
export const taskWithStatusSchema = taskSchema.extend({
  status: z.enum(['open', 'completed']),
});

/**
 * Tasks list response schema (cursor paginated)
 * Matches backend: { data: Task[], page: { limit, hasMore, nextCursor } }
 */
export const tasksResponseSchema = z.object({
  data: z.array(taskSchema),
  page: z.object({
    limit: z.number().int().positive(),
    hasMore: z.boolean(),
    nextCursor: z.string().nullable(),
  }),
});

/**
 * Create task request schema
 * Matches backend: category, title (1-255 chars), notes?, priority?, dueDate?
 * Note: idempotencyKey is sent as header, not in body
 */
export const createTaskSchema = z.object({
  category: z.enum(['work', 'personal', 'shopping', 'health', 'errands', 'other']).default('other'),
  title: z.string().min(1, 'Title is required').max(255, 'Title must be 255 characters or less'),
  notes: z.string().max(5000, 'Notes too long').nullable().optional(),
  priority: z.number().int().min(0).max(2).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), // YYYY-MM-DD
});

/**
 * Update task request schema
 * Matches backend: title?, notes?, priority?, dueDate?, version?
 * Note: version is optional for optimistic locking (if sent, must match)
 * Note: completedAt is NOT changed by PATCH - use complete/reopen endpoints
 */
export const updateTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255, 'Title must be 255 characters or less').optional(),
  notes: z.string().max(5000, 'Notes too long').nullable().optional(),
  priority: z.number().int().min(0).max(2).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), // YYYY-MM-DD
  version: z.number().int().positive().optional(),
}).refine(data =>
  data.title !== undefined ||
  data.notes !== undefined ||
  data.priority !== undefined ||
  data.dueDate !== undefined ||
  data.version !== undefined,
{
  message: 'At least one field is required',
});

/**
 * Complete task request schema
 * Matches backend: version (required for optimistic locking)
 */
export const completeTaskSchema = z.object({
  version: z.number().int().positive(),
});

/**
 * Reopen task request schema
 * Matches backend: version (required for optimistic locking)
 */
export const reopenTaskSchema = z.object({
  version: z.number().int().positive(),
});

/**
 * Type inference helpers (JSDoc for IDE support)
 * @typedef {z.infer<typeof taskSchema>} Task
 * @typedef {z.infer<typeof taskWithStatusSchema>} TaskWithStatus
 * @typedef {z.infer<typeof createTaskSchema>} CreateTaskInput
 * @typedef {z.infer<typeof updateTaskSchema>} UpdateTaskInput
 * @typedef {z.infer<typeof completeTaskSchema>} CompleteTaskInput
 * @typedef {z.infer<typeof reopenTaskSchema>} ReopenTaskInput
 */