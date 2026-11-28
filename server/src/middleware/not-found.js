// Not-found handler for unknown routes — mounted before the error handler.
// Returns NOT_FOUND in the standard JSON error format.

import { CODES } from '../errors/codes.js'
import { buildErrorBody } from '../errors/response.js'

/**
 * Handles unknown routes — returns 404 NOT_FOUND in the standard format.
 * @param {import('express').Request} req - Express request
 * @param {import('express').Response} res - Express response
 */
export function notFoundHandler(req, res) {
  const requestId = req.requestId || 'unknown'
  const body = buildErrorBody({
    statusCode: 404,
    code: CODES.NOT_FOUND,
    message: 'Route not found',
    requestId,
  })
  return res.status(404).json(body)
}