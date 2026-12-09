/**
 * Utility functions for date formatting
 */
export function formatDate(date) {
  if (date instanceof Date) {
    return date.toISOString().split('T')[0];
  }
  if (typeof date === 'string') {
    return date.split('T')[0];
  }
  const d = new Date(date);
  return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

/**
 * Get today's date in YYYY-MM-DD format
 * Required as query parameter when filtering tasks by 'due' (today, overdue, upcoming)
 */
export function getTodayDate() {
  return formatDate(new Date());
}

export function isToday(dateString) {
  if (!dateString) return false;
  const today = getTodayDate();
  return dateString === today;
}

export function isOverdue(dateString) {
  if (!dateString) return false;
  const today = getTodayDate();
  return dateString < today;
}