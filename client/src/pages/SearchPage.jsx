/**
 * Search page - full-text search across tasks
 */

import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { searchTasks } from '../features/tasks/api.js';
import { queryKeys } from '../lib/query-keys.js';
import { TaskList } from '../components/tasks/TaskList.jsx';
import { LoadingSpinner } from '../components/ui/LoadingSpinner.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Debounce search query
  const handleQueryChange = useCallback((value) => {
    setQuery(value);
    const timer = setTimeout(() => setDebouncedQuery(value), 300);
    return () => clearTimeout(timer);
  }, []);

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useQuery({
    queryKey: queryKeys.tasks.search(debouncedQuery),
    queryFn: ({ pageParam }) => searchTasks(debouncedQuery, pageParam, 50),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: undefined,
    enabled: debouncedQuery.length >= 2,
    select: (data) => ({
      pages: data.pages,
      pageParams: data.pageParams,
    }),
  });

  const tasks = data?.pages.flatMap(page => page.data) || [];

  if (isLoading && debouncedQuery.length >= 2) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12 text-red-600 dark:text-red-400">
        Search failed
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Search</h1>
      </header>

      {/* Search input */}
      <div className="mb-6">
        <label htmlFor="search" className="sr-only">Search tasks</label>
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            id="search"
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search tasks... (minimum 2 characters)"
            className="w-full pl-10 pr-4 py-3 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            autoFocus
          />
          {query && (
            <button
              onClick={() => { setQuery(''); setDebouncedQuery(''); }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              aria-label="Clear search"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {debouncedQuery.length > 0 && debouncedQuery.length < 2 && (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          Type at least 2 characters to search
        </div>
      )}

      {debouncedQuery.length >= 2 && tasks.length === 0 && !isLoading && (
        <EmptyState
          icon="search"
          title="No results found"
          message={`No tasks matching "${debouncedQuery}"`}
        />
      )}

      {debouncedQuery.length >= 2 && tasks.length > 0 && (
        <>
          <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
            {tasks.length} result{tasks.length !== 1 ? 's' : ''} for &ldquo;{debouncedQuery}&rdquo;
          </p>
          <TaskList
            tasks={tasks}
            onLoadMore={fetchNextPage}
            hasMore={hasNextPage}
            isLoadingMore={isFetchingNextPage}
          />
        </>
      )}
    </div>
  );
}