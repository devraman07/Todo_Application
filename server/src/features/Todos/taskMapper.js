// Task mapper: converts request input to database values and database rows to response objects.
// The ONLY place that converts timestamps between string/Date formats.

/**
 * Convert an ISO 8601 date-time string (with Z or offset) or null to a JavaScript Date.
 * Rejects date-only values (no time component) with a descriptive error.
 * @param {string|string|null} value - ISO date-time string or null
 * @returns {Date|null} A Date object in UTC, or null
 * @throws {Error} If value is a date-only string (no time)
 */
export function stringToDate(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== 'string') {
    // If it's already a Date, return as-is (caller responsibility to ensure it's valid)
    return value;
  }

  // Try to parse as ISO 8601 date-time
  const date = new Date(value);

  // Check if parsing failed
  if (isNaN(date.getTime())) {
    const error = new Error(`Invalid dueAt format: "${value}"`);
    error.status = 400;
    error.code = "VALIDATION_FAILED";
    throw error;
  }

  // Reject date-only values (e.g., "2026-12-01") - they have no time component
  // A valid date-time should have a time component, or we can check if the
  // user explicitly sent just a date which should be rejected
  const timeStr = value.trim().toLowerCase();
  // Patterns like "2026-12-01" (date only) or "2026-12-01T00:00:00Z" (midnight)
  // We accept ISO strings with time, but reject pure date strings
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(value) ||
    /^\d{4}-\d{2}-\d{2}T00:00:00/.test(value) ||
    /^\d{4}-\d{2}-\d{2}T00:00:00Z/.test(value)
  ) {
    const error = new Error(`Date-only values are not accepted for dueAt. Use an ISO 8601 date-time, e.g. "2026-12-01T17:00:00.000Z".`);
    error.status = 400;
    error.code = "VALIDATION_FAILED";
    throw error;
  }

  return date;
}

/**
 * Convert a JavaScript Date object to an ISO 8601 UTC string with milliseconds.
 * Always produces format like "2026-12-01T17:00:00.000Z".
 * @param {Date|null} date - A Date object or null
 * @returns {string|null} ISO 8601 UTC string with milliseconds, or null
 */
export function dateToISOString(date) {
  if (date === null || date === undefined) {
    return null;
  }

  // If it's already a string, return as-is (assumed already ISO formatted).
  // This keeps the mapper robust when mock/service data uses strings instead of Date objects.
  if (typeof date === 'string') {
    return date;
  }

  // Ensure we get UTC with milliseconds
  const utc = new Date(date.getTime() + date.getTimezoneOffset() * 60000);
  return utc.toISOString();
}

/**
 * Convert a database row (with Date objects) to the contract task response object.
 * Only includes the fields defined in the contract: id, category, title, notes, priority, dueAt, completedAt, createdAt, updatedAt, version.
 * Converts all Date fields to ISO 8601 UTC strings with milliseconds.
 * @param {object} row - A database row object (from Drizzle)
 * @returns {object} Contract-compliant task object with ISO string timestamps
 */
export function rowToTask(row) {
  if (!row) return null;

  return {
    id: row.id,
    category: row.category,
    title: row.title,
    notes: row.notes,
    priority: row.priority,
    dueAt: dateToISOString(row.dueAt),
    completedAt: dateToISOString(row.completedAt),
    createdAt: dateToISOString(row.createdAt),
    updatedAt: dateToISOString(row.updatedAt),
    version: row.version,
  };
}

/**
 * Convert request body fields to database values.
 * Handles conversion of string timestamps to Date objects and applies defaults.
 * @param {object} body - The request body (may contain string timestamps)
 * @returns {object} Database-ready values with Date objects and defaults applied
 */
export function bodyToDB(body) {
  const { title, notes, priority, dueAt, category } = body;

  return {
    title: title ? title.trim() : undefined,
    notes: notes !== undefined ? notes : null,
    priority: priority !== undefined ? Math.max(0, Math.min(2, priority)) : 1,
    category: category || 'other',
    dueAt: dueAt !== undefined ? stringToDate(dueAt) : undefined,
  };
}

/**
 * Validate that a dueAt value is acceptable (not date-only).
 * Returns the Date object if valid, or throws a 400 error.
 * @param {string|Date|null} value - The dueAt value from request
 * @returns {Date} A valid Date object
 * @throws {Error} With status 400 if invalid
 */
export function validateDueAt(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const date = stringToDate(value);
  return date;
}
