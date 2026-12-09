/**
 * Centralized TanStack Query keys
 * All keys are arrays with the most general segment first
 * This enables broad invalidation patterns
 */

/**
 * Normalize filter object for consistent cache keys
 * Removes undefined fields and applies defaults
 * @param {Object} filters - Raw filter object
 * @returns {Object} Normalized filter object
 */
function normalizeFilters(filters = {}) {
  const normalized = {};

  // Only include defined values
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      normalized[key] = value;
    }
  }

  // Apply defaults for known filters
  if (normalized.status === undefined) {
    normalized.status = 'open';
  }
  if (normalized.sort === undefined) {
    normalized.sort = 'dueDate';
  }
  if (normalized.order === undefined) {
    normalized.order = 'asc';
  }
  if (normalized.limit === undefined) {
    normalized.limit = 50;
  }

  // Sort keys for consistent cache keys
  return Object.keys(normalized)
    .sort()
    .reduce((obj, key) => {
      obj[key] = normalized[key];
      return obj;
    }, {});
}

export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'],
  },

  lists: {
    all: () => ['lists'],
  },

  tasks: {
    all: () => ['tasks'],
    list: (filters) => ['tasks', 'list', normalizeFilters(filters)],
    detail: (taskId) => ['tasks', 'detail', taskId],
    search: (q) => ['tasks', 'list', normalizeFilters({ q })],
    summary: () => ['tasks', 'summary'],
  },

  account: {
    me: () => ['auth', 'me'], // Same cache entry as the user
  },
};

export { normalizeFilters };