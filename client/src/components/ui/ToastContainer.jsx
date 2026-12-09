/**
 * Toast container with portal and aria-live region
 */

import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Toast } from './Toast.jsx';
import { ToastAPI, TOAST_EVENTS, listeners } from './ToastAPI.js';

function useToastStore() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const callback = (event) => {
      switch (event.type) {
        case TOAST_EVENTS.ADD:
          setToasts(prev => [...prev, event.toast]);
          break;
        case TOAST_EVENTS.REMOVE:
          setToasts(prev => prev.filter(t => t.id !== event.id));
          break;
        case TOAST_EVENTS.CLEAR:
          setToasts([]);
          break;
      }
    };

    listeners.add(callback);
    return () => listeners.delete(callback);
  }, []);

  const dismiss = useCallback((id) => {
    ToastAPI.dismiss(id);
  }, []);

  return { toasts, dismiss };
}

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore();

  // Inject animation styles once
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes slide-in {
        from { opacity: 0; transform: translateX(100%); }
        to { opacity: 1; transform: translateX(0); }
      }
      @keyframes fade-out {
        from { opacity: 1; transform: translateX(0); }
        to { opacity: 0; transform: translateX(100%); }
      }
      .animate-slide-in { animation: slide-in 0.3s ease-out; }
      .animate-fade-out { animation: fade-out 0.2s ease-in forwards; }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  if (toasts.length === 0) return null;

  // Render toasts in a portal to fixed position container
  return createPortal(
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-2 pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast toast={toast} onClose={dismiss} />
        </div>
      ))}
    </div>,
    document.body
  );
}