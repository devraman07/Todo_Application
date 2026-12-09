/**
 * Zod schemas for auth feature matching backend validation
 */

import { z } from 'zod';

/**
 * Register request schema
 * Matches backend: name (1-100 chars), email (valid email), password (8-128 chars, max 72 bytes)
 */
export const registerSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name must be 100 characters or less'),
  email: z.string().email({ message: 'Invalid email address' }).max(254, 'Email too long'),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128, 'Password too long')
    .refine(
      (val) => new TextEncoder().encode(val).length <= 72,
      'Password exceeds maximum byte length (72 bytes)'
    ),
});

/**
 * Login request schema
 * Matches backend: email (valid), password (required)
 */
export const loginSchema = z.object({
  email: z.string().email({ message: 'Invalid email address' }),
  password: z.string().min(1, 'Password is required'),
});

/**
 * Refresh response schema
 * Matches backend: accessToken (string)
 */
export const refreshResponseSchema = z.object({
  accessToken: z.string().min(1),
  expiresIn: z.number().optional(),
});

/**
 * User schema (from /v1/auth/me)
 * Matches backend: id, email, displayName, createdAt, deletionScheduledAt
 */
export const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email({ message: 'Invalid email format' }),
  displayName: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  createdAt: z.string(),
  deletionScheduledAt: z.string().nullable().optional(),
});

/**
 * Auth me response schema
 */
export const authMeResponseSchema = z.object({
  user: userSchema,
});

/**
 * Register response schema
 * Matches backend: accessToken, user
 */
export const registerResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
  expiresIn: z.number().optional(),
});

/**
 * Login response schema
 * Matches backend: accessToken, user
 */
export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
  expiresIn: z.number().optional(),
  deletionCancelled: z.boolean().optional(),
});

/**
 * Type inference helpers (JSDoc for JS files)
 * @typedef {z.infer<typeof registerSchema>} RegisterInput
 * @typedef {z.infer<typeof loginSchema>} LoginInput
 * @typedef {z.infer<typeof userSchema>} User
 */
