/**
 * Toast API - Global toast notification system
 * Separated from ToastContainer to satisfy react-refresh/only-export-components
 */

let toastId = 0;
export const listeners = new Set();

export const TOAST_EVENTS = {
  ADD: 'toast:add',
  REMOVE: 'toast:remove',
  CLEAR: 'toast:clear',
};

// Global toast API
export const ToastAPI = {
  show: (message, options = {}) => {
    const id = ++toastId;
    const toast = {
      id,
      type: options.type || 'info',
      title: options.title,
      message,
      duration: options.duration ?? 5000,
    };
    listeners.forEach(cb => cb({ type: TOAST_EVENTS.ADD, toast }));
    return id;
  },
  success: (message, options = {}) => ToastAPI.show(message, { ...options, type: 'success' }),
  error: (message, options = {}) => ToastAPI.show(message, { ...options, type: 'error' }),
  warning: (message, options = {}) => ToastAPI.show(message, { ...options, type: 'warning' }),
  info: (message, options = {}) => ToastAPI.show(message, { ...options, type: 'info' }),
  dismiss: (id) => {
    listeners.forEach(cb => cb({ type: TOAST_EVENTS.REMOVE, id }));
  },
  clear: () => {
    listeners.forEach(cb => cb({ type: TOAST_EVENTS.CLEAR }));
  },
};