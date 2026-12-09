/**
 * Task form component for creating/editing tasks
 */

import { useState, useEffect, useRef, useWatch } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LoadingSpinner } from '../ui/LoadingSpinner.jsx';
import { clsx } from 'clsx';

const taskFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500, 'Title must be 500 characters or less'),
  notes: z.string().max(5000, 'Notes too long').optional(),
  dueDate: z.string().optional(),
});

export function TaskForm({ onSubmit, onCancel, isSubmitting }) {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const dateInputRef = useRef(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
    control,
  } = useForm({
    resolver: zodResolver(taskFormSchema),
    mode: 'onBlur',
    defaultValues: {
      title: '',
      notes: '',
      dueDate: '',
    },
  });

  const title = useWatch({
    control,
    name: 'title',
    defaultValue: '',
  });

  // Focus title input on mount
  useEffect(() => {
    const input = document.querySelector('input[name="title"]');
    input?.focus();
  }, []);

  // Handle date picker click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (dateInputRef.current && !dateInputRef.current.contains(e.target)) {
        setShowDatePicker(false);
      }
    }
    if (showDatePicker) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDatePicker]);

  const handleFormSubmit = (data) => {
    onSubmit({
      title: data.title.trim(),
      notes: data.notes?.trim() || undefined,
      dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="mb-6 p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 animate-slide-down" noValidate>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-medium text-gray-900 dark:text-white">New Task</h2>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:text-gray-300 dark:hover:bg-gray-700 transition-colors"
          aria-label="Close form"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="space-y-4">
        {/* Title */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
            Title <span className="text-red-500" aria-hidden="true">*</span>
          </label>
          <input
            {...register('title')}
            id="title"
            type="text"
            className={clsx(
              'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white',
              'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
              errors.title ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
            )}
            aria-invalid={errors.title ? 'true' : 'false'}
            aria-describedby={errors.title ? 'title-error' : undefined}
            disabled={isSubmitting}
            autoFocus
          />
          {errors.title && (
            <p id="title-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
              {errors.title.message}
            </p>
          )}
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
            Notes (optional)
          </label>
          <textarea
            {...register('notes')}
            id="notes"
            rows={3}
            className={clsx(
              'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white resize-none',
              'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
              'border-gray-300 dark:border-gray-600'
            )}
            disabled={isSubmitting}
            placeholder="Add details..."
          />
        </div>

        {/* Due Date */}
        <div>
          <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
            Due Date (optional)
          </label>
          <div className="relative" ref={dateInputRef}>
            <input
              {...register('dueDate')}
              id="dueDate"
              type="date"
              className={clsx(
                'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white',
                'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
                'border-gray-300 dark:border-gray-600'
              )}
              disabled={isSubmitting}
              onClick={() => setShowDatePicker(true)}
            />
            {showDatePicker && (
              <div className="absolute bottom-full left-0 right-0 mb-1 p-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg">
                <div className="grid grid-cols-3 gap-1 p-2">
                  <button
                    type="button"
                    onClick={() => { setValue('dueDate', new Date().toISOString().split('T')[0]); setShowDatePicker(false); }}
                    className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => { const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); setValue('dueDate', tomorrow.toISOString().split('T')[0]); setShowDatePicker(false); }}
                    className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={() => { const nextWeek = new Date(); nextWeek.setDate(nextWeek.getDate() + 7); setValue('dueDate', nextWeek.toISOString().split('T')[0]); setShowDatePicker(false); }}
                    className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                  >
                    Next Week
                  </button>
                  <button
                    type="button"
                    onClick={() => { setValue('dueDate', ''); setShowDatePicker(false); }}
                    className="px-2 py-1 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded col-span-3"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Submit buttons */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !title.trim()}
            className={clsx(
              'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
              'bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800',
              'disabled:opacity-50 disabled:cursor-not-allowed'
            )}
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <LoadingSpinner size="sm" />
                Creating...
              </span>
            ) : (
              'Create Task'
            )}
          </button>
        </div>
      </div>
    </form>
  );
}

// Animation styles (injected via style in parent or global)