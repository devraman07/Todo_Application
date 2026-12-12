// Central Express error-handling middleware — mounted last with
// the standard four-argument signature (err, req, res, next).

import { CODES } from '../errors/codes.js'
import { buildErrorBody } from '../errors/response.js'
import { zodToValidationError } from '../errors/validator.js'
import { mapError } from '../errors/mapper.js'

/**
 * Express error-handling middleware.
 * Converts various error types into the standard JSON error format.
 *
 * @param {Error} err - The error object
 * @param {import('express').Request} req - Express request
 * @param {import('express').Response} res - Express response
 * @param {import('express').NextFunction} next - Express next function
 */
export function errorHandler(err, req, res, next) {
  // Extract requestId from request (set by middleware upstream)
  const requestId = req.requestId || 'unknown'

  // Step 1: If it's an AppError, use its status and code directly
  if (err && err.status && err.code) {
    const body = buildErrorBody({
      statusCode: err.status,
      code: err.code,
      message: err.message,
      requestId,
      details: err.details,
    })
    return res.status(err.status).json(body)
  }

  // Step 2: Convert Zod validation errors
  if (err && err.issues) {
    const { error: zodError, details } = zodToValidationError(err)
    const body = buildErrorBody({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      message: 'One or more fields are invalid.',
      requestId,
      details,
    })
    return res.status(400).json(body)
  }

  // Step 3: Map the error to (statusCode, code) using the pure mapper
  const mapping = mapError(err)
  const { statusCode, code } = mapping

  // Step 4: Build the error body
  // For INTERNAL_ERROR, never expose the raw error message - use a fixed message
  // The real error is logged elsewhere (not shown to the client)
  let bodyMessage;
  if (code === 'INTERNAL_ERROR') {
    bodyMessage = 'An unexpected error occurred';
  } else if (code === 'RATE_LIMITED') {
    bodyMessage = 'Too many requests. Please try again later.';
  } else {
    bodyMessage = err.message || 'An error occurred';
  }

  // For RATE_LIMITED, ensure Retry-After header is set
  if (code === 'RATE_LIMITED' && mapping.retryAfter) {
    res.set('Retry-After', mapping.retryAfter)
  }

  const body = buildErrorBody({
    statusCode,
    code,
    message: bodyMessage,
    requestId,
    details: code === 'VALIDATION_FAILED' ? err.details : undefined,
  })

  // Step 5: Set status and send
  res.status(statusCode).json(body)
}