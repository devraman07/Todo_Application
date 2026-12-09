/**
 * Inbox page - tasks without a specific category (shows all open tasks)
 */

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { fetchTasks } from '../features/tasks/api.js';
import { queryKeys } from '../lib/query-keys.js';
import { TaskList } from '../components/tasks/TaskList.jsx';
import { LoadingSpinner } from '../components/ui/LoadingSpinner.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { CATEGORIES } from '../features/tasks/categories.js';

export function InboxPage() {
  const { category } = useParams();

  // Build filters - category comes from URL for /categories/:category
  const filters = { status: 'open' };
  if (category) {
    filters.category = category;
  }

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useQuery({
    queryKey: queryKeys.tasks.list(filters),
    queryFn: ({ pageParam }) => fetchTasks({ ...filters, cursor: pageParam, limit: 50 }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    select: (data) => ({
      pages: data.pages,
      pageParams: data.pageParams,
    }),
  });

  const tasks = data?.pages.flatMap(page => page.data) || [];

  // Display name for header
  const displayName = category ? category.charAt(0).toUpperCase() + category.slice(1) : 'Inbox';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12 text-red-600 dark:text-red-400">
        Failed to load tasks
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{displayName}</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          {tasks.length} task{tasks.length !== 1 ? 's' : ''}
        </p>
      </header>

      {tasks.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="Inbox is empty"
          message="Create a task to get started."
        />
      ) : (
        <TaskList
          tasks={tasks}
          onLoadMore={fetchNextPage}
          hasMore={hasNextPage}
          isLoadingMore={isFetchingNextPage}
        />
      )}
    </div>
  );
}