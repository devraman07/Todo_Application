/**
 * 404 Not Found page
 */

import { Link } from 'react-router-dom';
import { clsx } from 'clsx';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <h1 className="text-9xl font-bold text-gray-200 dark:text-gray-800 leading-none">404</h1>
        <h2 className="text-2xl font-medium text-gray-900 dark:text-white mt-4 mb-2">Page not found</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-8">
          Sorry, we couldn't find the page you're looking for. It might have been moved or doesn't exist.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/today"
            className={clsx(
              'px-6 py-3 text-sm font-medium rounded-lg transition-colors',
              'bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800'
            )}
          >
            Go to Today
          </Link>
          <Link
            to="/inbox"
            className={clsx(
              'px-6 py-3 text-sm font-medium rounded-lg transition-colors',
              'bg-gray-100 text-gray-900 hover:bg-gray-200 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800'
            )}
          >
            Go to Inbox
          </Link>
        </div>
      </div>
    </div>
  );
}