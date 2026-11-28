// Pure function — converts a Zod validation error into a VALIDATION_FAILED
// AppError with a details array of { field, issue } objects.

// No Express dependency; works with plain objects or Zod error output.

/**
 * Extracts field-level errors from a Zod error object.
 * @param {Object} zodError - Zod error object (typically from .flatten() or .issues)
 * @returns {Array} Array of { field, issue } objects
 */
export function extractZodErrors(zodError) {
  const details = []

  if (zodError && zodError.issues) {
    for (const issue of zodError.issues) {
      const path = issue.path.join('.')
      details.push({
        field: path || 'unknown',
        issue: issue.message,
      })
    }
  }

  return details
}

/**
 * Converts a Zod validation error into a VALIDATION_FAILED AppError.
 * @param {Object} zodError - Zod error (from schema.validate() or .validate())
 * @returns {Object} { error: AppError, details: Array }
 */
export function zodToValidationError(zodError) {
  const details = extractZodErrors(zodError)
  const status = 400
  const code = 'VALIDATION_FAILED'

  const error = new Error(code)
  error.status = status
  error.code = code
  error.message = code === 'VALIDATION_FAILED' ? 'One or more fields are invalid.' : message || 'Validation failed'
  error.details = details
  error.name = 'ZodValidationError'

  return { error, details }
}