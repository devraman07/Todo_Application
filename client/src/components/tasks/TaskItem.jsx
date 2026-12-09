/**
 * Individual task item component
 */

import { useState, useRef, useEffect } from 'react';
import { format, isToday, isTomorrow, isPast } from 'date-fns';
import { clsx } from 'clsx';
import { ApiError } from '../../lib/api-error.js';
import { ChangedElsewhereDialog } from '../ui/ChangedElsewhereDialog.jsx';
import { Toast } from '../ui/Toast.jsx';
import { updateTaskWithVersion } from '../../features/tasks/api.js';

function MoreHorizontalIcon({ className }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01" />
    </svg>
  );
}

function EditIcon({ className }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  );
}

function Trash2Icon({ className }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
    </svg>
  );
}

function CalendarIcon({ className }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}

function CheckIcon({ className }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function TaskItem({
  task,
  onComplete,
  onReopen,
  onDelete,
  isCompleting,
  isReopening,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNotes, setEditNotes] = useState(task.notes || '');
  const [editDueDate, setEditDueDate] = useState(task.dueDate ? task.dueDate.split('T')[0] : '');
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef(null);
  const inputRef = useRef(null);
  const [showConflictDialog, setShowConflictDialog] = useState(false);
  const [conflictServerData, setConflictServerData] = useState(null);
  const [conflictLocalData, setConflictLocalData] = useState(null);

  // Compute status from completedAt
  const isCompleted = !!task.completedAt;
  const dueDate = task.dueDate ? new Date(task.dueDate) : null;
  const isOverdue = dueDate && isPast(dueDate) && !isCompleted;
  const isDueToday = dueDate && isToday(dueDate);
  const isDueTomorrow = dueDate && isTomorrow(dueDate);

  // Focus input when editing starts
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSave = async () => {
    const updateData = {
      title: editTitle.trim(),
      notes: editNotes.trim() || null,
      dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
      version: task.version,
    };

    try {
      await updateTaskWithVersion(task.id, updateData);
      setIsEditing(false);
    } catch (error) {
      if (error instanceof ApiError && error.isConflict()) {
        setConflictServerData({
          title: task.title,
          notes: task.notes,
          dueDate: task.dueDate,
          version: error.serverVersion,
        });
        setConflictLocalData({
          title: editTitle.trim(),
          notes: editNotes.trim() || null,
          dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
          version: task.version,
        });
        setShowConflictDialog(true);
      } else {
        Toast.error(error.message || 'Failed to update task');
        setIsEditing(false);
      }
    }
  };

  const handleRetryWithLatest = async () => {
    if (!conflictServerData) return;
    try {
      await updateTaskWithVersion(task.id, {
        title: editTitle.trim(),
        notes: editNotes.trim() || null,
        dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
        version: conflictServerData.version,
      });
      setIsEditing(false);
      setShowConflictDialog(false);
      setConflictServerData(null);
      setConflictLocalData(null);
    } catch (error) {
      Toast.error(error.message || 'Failed to update task');
    }
  };

  const handleDiscardChanges = () => {
    setIsEditing(false);
    setShowConflictDialog(false);
    // Reset form to current task values
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
    setEditDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
  };

  const handleCancel = () => {
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
    setEditDueDate(task.dueDate ? task.dueDate.split('T')[0] : '');
    setIsEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  const formatDueDate = (date) => {
    if (isToday(date)) return 'Today';
    if (isTomorrow(date)) return 'Tomorrow';
    return format(date, 'MMM d, yyyy');
  };

  const getDueDateClasses = () => {
    if (isOverdue) return 'text-red-600 dark:text-red-400';
    if (isDueToday) return 'text-blue-600 dark:text-blue-400';
    if (isDueTomorrow) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-gray-500 dark:text-gray-400';
  };

  return (
    <>
      <div
        className={clsx(
          'group relative bg-white dark:bg-gray-800 rounded-lg border p-4 transition-all',
          'hover:shadow-md',
          isCompleted && 'opacity-60 bg-gray-50 dark:bg-gray-700/50'
        )}
        role="listitem"
      >
        <div className="flex items-start gap-3">
          {/* Checkbox */}
          <button
            onClick={() => isCompleted ? onReopen(task) : onComplete(task)}
            disabled={isCompleting || isReopening}
            className={clsx(
              'flex-shrink-0 mt-1 w-5 h-5 rounded border-2 transition-colors',
              'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800',
              isCompleted
                ? 'bg-green-500 border-green-500 text-white'
                : 'border-gray-300 dark:border-gray-600 hover:border-blue-500'
            )}
            aria-label={isCompleted ? 'Mark open' : 'Mark complete'}
            aria-pressed={isCompleted}
          >
            {isCompleted && <CheckIcon className="w-3.5 h-3.5 mx-auto my-0.5" />}
            {(isCompleting || isReopening) && (
              <div className="w-3.5 h-3.5 mx-auto my-0.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
            )}
          </button>

          {/* Content */}
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <div className="space-y-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onBlur={handleSave}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Task title"
                />
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={2}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  placeholder="Notes (optional)"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={handleSave}
                    className="px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={handleCancel}
                    className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h3 className={clsx(
                  'text-sm font-medium truncate',
                  isCompleted
                    ? 'line-through text-gray-400 dark:text-gray-500'
                    : 'text-gray-900 dark:text-white'
                )}>
                  {task.title}
                </h3>
                {task.notes && (
                  <p className={clsx(
                    'mt-1 text-sm truncate',
                    isCompleted
                      ? 'line-through text-gray-400 dark:text-gray-500'
                      : 'text-gray-500 dark:text-gray-400'
                  )}>
                    {task.notes}
                  </p>
                )}
                {dueDate && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <CalendarIcon className={clsx('w-3.5 h-3.5', getDueDateClasses())} aria-hidden="true" />
                    <span className={clsx('text-xs font-medium', getDueDateClasses())}>
                      {formatDueDate(dueDate)}
                    </span>
                    {isOverdue && (
                      <span className="text-xs text-red-600 dark:text-red-400 font-medium">(Overdue)</span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:text-gray-300 dark:hover:bg-gray-700 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
              aria-label="More options"
              aria-expanded={showMenu}
              aria-haspopup="true"
            >
              <MoreHorizontalIcon className="w-5 h-5" />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-full mt-1 w-40 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 z-10">
                <button
                  onClick={() => { setIsEditing(true); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <EditIcon className="w-4 h-4" />
                  Edit
                </button>
                <button
                  onClick={() => { onDelete(task.id); setShowMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30"
                >
                  <Trash2Icon className="w-4 h-4" />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <ChangedElsewhereDialog
        isOpen={showConflictDialog}
        onClose={() => setShowConflictDialog(false)}
        onRetry={handleRetryWithLatest}
        onDiscard={handleDiscardChanges}
        serverData={conflictServerData}
        localData={conflictLocalData}
        title="Task Modified Elsewhere"
        message="This task was modified in another session. Your changes conflict with the latest version."
      />
    </>
  );
}