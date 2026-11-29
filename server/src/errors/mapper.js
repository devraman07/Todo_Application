// Pure function — maps error types to (statusCode, errorCode) tuples.
// Testable in isolation without starting Express.

import { CODES } from './codes.js'

/**
 * Maps a error type/condition to an (HTTP status, error code) tuple.
 * Used by the Express error handler to determine the correct response.
 *
 * @param {string|Error} error - The error type or error object to map
 * @param {Object} [opts] - Optional options
 * @param {Object} [opts.cause] - The underlying cause/error object
 * @returns {Object} { statusCode, code } mapping
 */
export function mapError(error, opts = {}) {
  // Handle AppError instances directly — they already have status and code
  if (error && error.status && error.code) {
    return { statusCode: error.status, code: error.code }
  }

  // Handle Zod validation errors — delegate to validator
  if (error && error.issues) {
    return { statusCode: 400, code: 'VALIDATION_FAILED' }
  }

  // Handle body-parser errors
  if (error && error.type) {
    switch (error.type) {
      case 'entity.too.large':
        return { statusCode: 413, code: CODES.PAYLOAD_TOO_LARGE }
      case 'encoding':
      case 'invalid':
        return { statusCode: 415, code: CODES.UNSUPPORTED_MEDIA_TYPE }
      default:
        return { statusCode: 400, code: CODES.INVALID_JSON }
    }
  }

  // Handle express-rate-limit errors
  if (error && error.statusCode && error.headers) {
    // rate-limit response
    const retryAfter = error.headers['retry-after']
    return {
      statusCode: 429,
      code: CODES.RATE_LIMITED,
      // Retry-After will be set on the response by the caller
    }
  }

  // Handle Drizzle/Neon Postgres error codes
  if (error && error.code) {
    switch (error.code) {
      case '23505': // unique violation
        return { statusCode: 409, code: CODES.CONFLICT }
      case '23503': // foreign key violation
        return { statusCode: 404, code: CODES.NOT_FOUND }
      case '23502': // not_null_violation - missing required field (e.g. user_id, list_id)
        // This is a server bug (missing user_id or list_id), not a client error
        // Return 500 INTERNAL_ERROR so the detail is logged but not exposed to the client
        return { statusCode: 500, code: CODES.INTERNAL_ERROR }
      case '23514': // check violation
        return { statusCode: 400, code: CODES.VALIDATION_FAILED }
      default:
        // Unknown Postgres error — never expose constraint name or SQL text
        return { statusCode: 500, code: CODES.INTERNAL_ERROR }
    }
  }

  // Handle any other Error instance
  if (error instanceof Error) {
    return { statusCode: 500, code: CODES.INTERNAL_ERROR }
  }

  // Unrecognized — default to INTERNAL_ERROR
  return { statusCode: 500, code: CODES.INTERNAL_ERROR }
}