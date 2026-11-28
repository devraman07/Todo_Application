// Response-formatting helper — builds the standard error body JSON
// and reads requestId from the request.

/**
 * Builds the standard error response body.
 * @param {Object} opts - Options object
 * @param {number} opts.statusCode - HTTP status code
 * @param {string} opts.code - Error code (e.g. 'VALIDATION_FAILED')
 * @param {string} opts.message - Error message
 * @param {string} opts.requestId - Request ID (extracted from req)
 * @param {Array} [opts.details] - Details array (only for VALIDATION_FAILED)
 * @returns {Object} Standard error body object
 */
export function buildErrorBody({ statusCode, code, message, requestId, details }) {
  const body = {
    error: {
      code,
      message,
      requestId,
    },
  }

  if (details && details.length > 0) {
    body.error.details = details
  }

  return body
}