/**
 * Auth API functions
 */

import { z } from 'zod';
import { apiRequest } from '../../lib/api-client.js';
import {
  registerSchema,
  loginSchema,
  userSchema,
  registerResponseSchema,
  loginResponseSchema,
  refreshResponseSchema,
} from './schemas.js';

/**
 * Register a new user
 * POST /v1/auth/register
 * Returns: { accessToken, user }
 */
export async function register(name, email, password) {
  // Validate input
  const validated = registerSchema.parse({ name, email, password });

  const response = await apiRequest('/v1/auth/register', {
    method: 'POST',
    body: {
      email: validated.email,
      password: validated.password,
      displayName: validated.name,
    },
  });

  // Validate response
  const data = registerResponseSchema.parse(response);

  return data;
}

/**
 * Login user
 * POST /v1/auth/login
 * Returns: { accessToken, user }
 */
export async function login(email, password) {
  // Validate input
  const validated = loginSchema.parse({ email, password });

  const response = await apiRequest('/v1/auth/login', {
    method: 'POST',
    body: validated,
  });

  // Validate response
  const data = loginResponseSchema.parse(response);

  return data;
}

/**
 * Refresh access token
 * POST /v1/auth/refresh
 * Uses HttpOnly refresh cookie (credentials: include handled by apiRequest)
 * Returns: { accessToken }
 */
export async function refresh() {
  const response = await apiRequest('/v1/auth/refresh', {
    method: 'POST',
  });

  const data = refreshResponseSchema.parse(response);
  return data.accessToken;
}

/**
 * Logout user
 * POST /v1/auth/logout
 * Clears refresh cookie on backend
 */
export async function logout() {
  await apiRequest('/v1/auth/logout', {
    method: 'POST',
  });
}

/**
 * Get current user profile
 * GET /v1/auth/me
 * Returns: { data: User }
 */
export async function getMe() {
  const response = await apiRequest('/v1/auth/me');
  const data = userSchema.parse(response.user);
  return data;
}

/**
 * Request password reset
 * POST /v1/auth/forgot-password
 * Body: { email }
 */
export async function forgotPassword(email) {
  const validated = z.object({ email: z.string().email() }).parse({ email });
  await apiRequest('/v1/auth/forgot-password', {
    method: 'POST',
    body: validated,
  });
}

/**
 * Reset password with token
 * POST /v1/auth/reset-password
 * Body: { token, password }
 */
export async function resetPassword(token, password) {
  const validated = z.object({
    token: z.string().min(1),
    password: z.string().min(8).max(128),
  }).parse({ token, password });

  await apiRequest('/v1/auth/reset-password', {
    method: 'POST',
    body: validated,
  });
}

