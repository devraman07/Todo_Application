/**
 * Account API functions
 */

import { apiRequest } from '../../lib/api-client.js';
import {
  exportResponseSchema,
  deleteAccountSchema,
  deleteAccountResponseSchema,
} from './schemas.js';

/**
 * Export all user data
 * GET /v1/account/export
 * Returns: { data: { user, lists, tasks } }
 */
export async function exportData() {
  const response = await apiRequest('/v1/account/export');
  return exportResponseSchema.parse(response);
}

/**
 * Request account deletion
 * POST /v1/account/delete
 * Body: { password }
 * Returns: { deletionScheduledAt: string }
 */
export async function deleteAccount(password) {
  const validated = deleteAccountSchema.parse({ password });

  const response = await apiRequest('/v1/account/delete', {
    method: 'POST',
    body: validated,
  });

  return deleteAccountResponseSchema.parse(response);
}

/**
 * Cancel account deletion
 * POST /v1/account/cancel-deletion
 */
export async function cancelDeletion() {
  await apiRequest('/v1/account/cancel-deletion', {
    method: 'POST',
  });
}