/**
 * Dialog for handling 409 Conflict (optimistic locking) - changed elsewhere
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function ChangedElsewhereDialog({
  isOpen,
  onClose,
  onRetry,
  onDiscard,
  serverData,
  localData,
  title = 'Conflict Detected',
  message = 'This item was modified by another session. Your changes conflict with the latest version.',
}) {
  const dialogRef = useRef(null);
  const previousActiveElement = useRef(null);

  // Focus management and focus trap
  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement;
      document.body.style.overflow = 'hidden';
      // Focus first focusable element
      setTimeout(() => {
        const focusable = dialogRef.current?.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        focusable?.focus();
      }, 0);
    } else {
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Focus trap
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e) {
      if (e.key !== 'Tab') return;
      const focusables = dialogRef.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusables?.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Escape key handling
  useEffect(() => {
    if (!isOpen) return;
    function handleEscape(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const content = (
    <div
      className="fixed inset-0 z-[600] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-title"
      aria-describedby="conflict-message"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Dialog */}
      <div
        ref={dialogRef}
        className="relative w-full max-w-md bg-white dark:bg-gray-800 rounded-xl shadow-xl animate-slide-down"
      >
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-warning-light dark:bg-warning-light/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-warning dark:text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <h2 id="conflict-title" className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
              <p id="conflict-message" className="mt-1 text-sm text-gray-600 dark:text-gray-400">{message}</p>
            </div>
          </div>

          {/* Diff preview */}
          {(serverData || localData) && (
            <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="font-medium text-gray-500 dark:text-gray-400 mb-2">Server Version</p>
                  <pre className="whitespace-pre-wrap text-gray-900 dark:text-white max-h-32 overflow-auto">{JSON.stringify(serverData, null, 2)}</pre>
                </div>
                <div>
                  <p className="font-medium text-gray-500 dark:text-gray-400 mb-2">Your Version</p>
                  <pre className="whitespace-pre-wrap text-gray-900 dark:text-white max-h-32 overflow-auto">{JSON.stringify(localData, null, 2)}</pre>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
          <button
            onClick={onDiscard}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Discard My Changes
          </button>
          <button
            onClick={onRetry}
            className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 transition-colors"
          >
            Retry with Latest
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.getElementById('portal-root') || document.body);
}