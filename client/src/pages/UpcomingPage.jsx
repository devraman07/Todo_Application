/**
 * Upcoming page - tasks due in the future
 */

import { useQuery } from '@tanstack/react-query';
import { fetchTasks } from '../features/tasks/api.js';
import { queryKeys } from '../lib/query-keys.js';
import { TaskList } from '../components/tasks/TaskList.jsx';
import { LoadingSpinner } from '../components/ui/LoadingSpinner.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { getTodayDate } from '../utils/date.js';

export function UpcomingPage() {
  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useQuery({
    queryKey: queryKeys.tasks.list({ due: 'upcoming', status: 'open' }),
    queryFn: ({ pageParam }) => fetchTasks({ due: 'upcoming', status: 'open', date: getTodayDate(), cursor: pageParam, limit: 50 }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    select: (data) => ({
      pages: data.pages,
      pageParams: data.pageParams,
    }),
  });

  const tasks = data?.pages.flatMap(page => page.data) || [];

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
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Upcoming</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          {tasks.length} upcoming task{tasks.length !== 1 ? 's' : ''}
        </p>
      </header>

      {tasks.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No upcoming tasks"
          message="Tasks with future due dates will appear here."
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