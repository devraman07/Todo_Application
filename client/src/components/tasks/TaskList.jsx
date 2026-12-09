/**
 * Task list component with infinite scroll and task items
 */

import { useCallback, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TaskItem } from './TaskItem.jsx';
import { LoadingSpinner } from '../ui/LoadingSpinner.jsx';
import { queryKeys } from '../../lib/query-keys.js';
import { completeTask, reopenTask, deleteTask } from '../../features/tasks/api.js';

export function TaskList({ tasks, onLoadMore, hasMore, isLoadingMore }) {
  const queryClient = useQueryClient();

  // Helper to create optimistic update timestamp
  const nowIso = () => new Date().toISOString();

  // Complete task mutation with optimistic update
  const completeMutation = useMutation({
    mutationFn: ({ taskId, version }) => completeTask(taskId, version),
    onMutate: async ({ taskId }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all() });

      // Snapshot previous value
      const previousTasks = queryClient.getQueryData(queryKeys.tasks.all());

      // Optimistically update
      queryClient.setQueryData(queryKeys.tasks.all(), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map(page => ({
            ...page,
            data: page.data.map(task =>
              task.id === taskId ? { ...task, completedAt: nowIso(), version: task.version + 1 } : task
            ),
          })),
        };
      });

      return { previousTasks };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKeys.tasks.all(), context.previousTasks);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
    },
  });

  // Reopen task mutation with optimistic update
  const reopenMutation = useMutation({
    mutationFn: ({ taskId, version }) => reopenTask(taskId, version),
    onMutate: async ({ taskId }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all() });
      const previousTasks = queryClient.getQueryData(queryKeys.tasks.all());

      queryClient.setQueryData(queryKeys.tasks.all(), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map(page => ({
            ...page,
            data: page.data.map(task =>
              task.id === taskId ? { ...task, completedAt: null, version: task.version + 1 } : task
            ),
          })),
        };
      });

      return { previousTasks };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKeys.tasks.all(), context.previousTasks);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
    },
  });

  // Delete task mutation with optimistic update
  const deleteMutation = useMutation({
    mutationFn: (taskId) => deleteTask(taskId),
    onMutate: async (taskId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all() });
      const previousTasks = queryClient.getQueryData(queryKeys.tasks.all());

      queryClient.setQueryData(queryKeys.tasks.all(), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map(page => ({
            ...page,
            data: page.data.filter(task => task.id !== taskId),
          })),
        };
      });

      return { previousTasks };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(queryKeys.tasks.all(), context.previousTasks);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
    },
  });

  const handleComplete = useCallback((task) => {
    completeMutation.mutate({ taskId: task.id, version: task.version });
  }, [completeMutation]);

  const handleReopen = useCallback((task) => {
    reopenMutation.mutate({ taskId: task.id, version: task.version });
  }, [reopenMutation]);

  const handleDelete = useCallback((taskId) => {
    deleteMutation.mutate(taskId);
  }, [deleteMutation]);

  // Load more on scroll
  useEffect(() => {
    if (!hasMore || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '200px' }
    );

    const sentinel = document.getElementById('task-list-sentinel');
    if (sentinel) observer.observe(sentinel);

    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, onLoadMore]);

  return (
    <div className="space-y-2" role="list" aria-label="Tasks">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          onComplete={handleComplete}
          onReopen={handleReopen}
          onDelete={handleDelete}
          isCompleting={completeMutation.isPending && completeMutation.variables?.taskId === task.id}
          isReopening={reopenMutation.isPending && reopenMutation.variables?.taskId === task.id}
          isDeleting={deleteMutation.isPending && deleteMutation.variables === task.id}
        />
      ))}

      {/* Load more sentinel */}
      {hasMore && (
        <div id="task-list-sentinel" className="py-4 text-center">
          {isLoadingMore && <LoadingSpinner size="md" className="mx-auto" />}
        </div>
      )}
    </div>
  );
}