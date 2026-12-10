// Logging policy middleware — placed before the error handler.
// Logs errors according to their status code category.
// 4xx errors: log at warn/info with requestId, code, and path. Do not log bodies.
// 5xx errors: log at error with full stack trace, then report to Sentry.
// Never log passwords, tokens, cookies, or Authorization headers.

import pino from 'pino'

// Create a pino logger instance with redaction of sensitive fields
const logger = pino({
  level: 'info',
  redact: ['password', 'passwor*', '*token*', '*credential*', 'authorization', 'auth'],
})

/**
 * Logs an error according to the logging policy.
 * 4xx errors: warn level with requestId, code, and path.
 * 5xx errors: error level with full stack trace.
 *
 * @param {number} statusCode - HTTP status code
 * @param {string} code - Error code (e.g. 'VALIDATION_FAILED')
 * @param {string} path - Request path
 * @param {string} requestId - Request ID
 * @param {Error} [err] - Error object (for 5xx stack trace)
 */
export function logError(statusCode, code, path, requestId, err) {
  const logData = {
    statusCode,
    code,
    requestId,
    path,
  }

  if (err) {
    // Remove potentially sensitive fields from error before logging
    const safeErr = {
      status: err.status,
      code: err.code,
    }
    Object.assign(logData, safeErr)
  }

  if (statusCode >= 500) {
    // 5xx: log at error with full stack trace
    logger.error(logData, { err, message: 'Internal error occurred' })
    // TODO: Report to Sentry here — in production, this would call sentry.captureException(err)
  } else if (statusCode >= 400) {
    // 4xx: log at warn level
    logger.warn(logData, `Error ${code} encountered`)
  } else {
    // For any other status, log at info
    logger.info(logData, `Request completed with status ${statusCode}`)
  }
}