/**
 * Zod schemas for account feature matching backend validation
 */

import { z } from 'zod';

/**
 * Account export response schema
 * Matches backend: { data: { user: User, tasks: Task[] } }
 */
export const exportDataSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email(),
    name: z.string(),
    createdAt: z.string().datetime(),
  }),
  tasks: z.array(z.object({
    id: z.string().uuid(),
    category: z.enum(['work', 'personal', 'shopping', 'health', 'errands', 'other']),
    title: z.string(),
    notes: z.string().nullable(),
    dueDate: z.string().datetime().nullable(),
    status: z.enum(['open', 'completed']),
    version: z.number().int().positive(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })),
});

/**
 * Export response schema
 */
export const exportResponseSchema = z.object({
  data: exportDataSchema,
});

/**
 * Delete account request schema
 * Matches backend: { password: string }
 */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required'),
});

/**
 * Delete account response schema
 * Matches backend: { deletionScheduledAt: string }
 */
export const deleteAccountResponseSchema = z.object({
  deletionScheduledAt: z.string().datetime(),
});

/**
 * Type inference helpers (JSDoc for IDE support)
 * @typedef {z.infer<typeof exportDataSchema>} ExportData
 * @typedef {z.infer<typeof deleteAccountSchema>} DeleteAccountInput
 */