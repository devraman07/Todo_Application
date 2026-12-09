/**
 * ApiError class for standardized error handling
 * Matches the backend error format from backend_api_contract.md
 */

export class ApiError extends Error {
  /**
   * @param {Object} params
   * @param {number} params.status - HTTP status code
   * @param {string} params.code - Error code from backend (e.g., VALIDATION_FAILED, UNAUTHENTICATED)
   * @param {string} params.message - Human-readable error message
   * @param {Array|undefined} params.details - Validation error details (field, issue)
   * @param {string|undefined} params.requestId - X-Request-Id from response header
   * @param {number|undefined} params.serverVersion - Server-side version for conflict errors
   */
  constructor({ status, code, message, details, requestId, serverVersion }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.serverVersion = serverVersion;
  }

  /**
   * Create ApiError from fetch Response
   * @param {Response} response - Fetch response
   * @param {Object} body - Parsed error body
   * @param {string} requestId - X-Request-Id header
   * @returns {ApiError}
   */
  static fromResponse(response, body, requestId) {
    const errorData = body?.error || {};
    return new ApiError({
      status: response.status,
      code: errorData.code || (response.status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR'),
      message: errorData.message || 'An error occurred',
      details: errorData.details,
      requestId,
      serverVersion: errorData.serverVersion,
    });
  }

  /**
   * Create ApiError for network failures
   * @returns {ApiError}
   */
  static fromNetworkError() {
    return new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'You appear to be offline.',
      details: undefined,
      requestId: undefined,
    });
  }

  /**
   * Check if error is a validation error
   * @returns {boolean}
   */
  isValidationError() {
    return this.code === 'VALIDATION_FAILED';
  }

  /**
   * Check if error is authentication related
   * @returns {boolean}
   */
  isAuthError() {
    return this.code === 'UNAUTHENTICATED';
  }

  /**
   * Check if error is a conflict (version mismatch, duplicate)
   * @returns {boolean}
   */
  isConflict() {
    return this.code === 'CONFLICT';
  }

  /**
   * Check if error is rate limited
   * @returns {boolean}
   */
  isRateLimited() {
    return this.code === 'RATE_LIMITED';
  }

  /**
   * Check if error is a server error
   * @returns {boolean}
   */
  isServerError() {
    return this.status >= 500 || this.code === 'INTERNAL_ERROR';
  }

  /**
   * Check if error should be reported to Sentry
   * @returns {boolean}
   */
  shouldReportToSentry() {
    return ['INTERNAL_ERROR', 'UNKNOWN_ERROR', 'NETWORK_ERROR'].includes(this.code);
  }
}