import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchTaskSummary, fetchTasks, createTask, completeTask } from '../../features/tasks/api.js';
import { queryKeys } from '../../lib/query-keys.js';
import { useAuth } from '../../context/useAuth.js';
import { LoadingSpinner } from '../ui/LoadingSpinner.jsx';
import { Toast } from '../ui/Toast.jsx';
import { clsx } from 'clsx';

// Icons
const NAV_ITEMS = [
  { path: '/today', label: 'Today', icon: CalendarDays, filter: { due: 'today', status: 'open' } },
  { path: '/upcoming', label: 'Upcoming', icon: CalendarRange, filter: { due: 'upcoming', status: 'open' } },
  { path: '/overdue', label: 'Overdue', icon: AlertTriangle, filter: { due: 'overdue', status: 'open' } },
  { path: '/categories/work', label: 'Work', icon: Briefcase, filter: { category: 'work', status: 'open' } },
  { path: '/categories/personal', label: 'Personal', icon: User, filter: { category: 'personal', status: 'open' } },
  { path: '/categories/shopping', label: 'Shopping', icon: ShoppingCart, filter: { category: 'shopping', status: 'open' } },
  { path: '/categories/health', label: 'Health', icon: Heart, filter: { category: 'health', status: 'open' } },
  { path: '/categories/errands', label: 'Errands', icon: Calendar, filter: { category: 'errands', status: 'open' } },
  { path: '/categories/other', label: 'Other', icon: Folder, filter: { category: 'other', status: 'open' } },
  { path: '/completed', label: 'Completed', icon: CheckCircle, filter: { status: 'completed' } },
];

function CalendarDays({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>; }
function CalendarRange({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>; }
function AlertTriangle({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>; }
function Briefcase({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>; }
function User({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>; }
function ShoppingCart({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>; }
function Heart({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>; }
function Calendar({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>; }
function Folder({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>; }
function CheckCircle({ className }) { return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>; }

export function Sidebar() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Fetch task summary
  const { data: summary, isLoading: summaryIsLoading } = useQuery({
    queryKey: queryKeys.tasks.summary(),
    queryFn: fetchTaskSummary,
    refetchOnWindowFocus: true,
  });

  const handleNavClick = (e) => {
    e.preventDefault();
    const href = e.currentTarget.getAttribute('href');
    if (href) navigate(href);
  };

  if (summaryIsLoading) {
    return (
      <aside className="w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <LoadingSpinner className="mx-auto" />
        </div>
      </aside>
    );
  }

  const isOpenInNav = (filter) => {
    if (!summary) return false;
    return summary.categories.some(cat => {
      const matchesCategory = cat.category === filter.category;
      if (filter.status === 'open') {
        return matchesCategory && cat.openCount > 0;
      }
      return false;
    });
  };

  return (
    <aside className="w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
      {/* Logo */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Todo App</h1>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isOpen = item.filter && isOpenInNav(item.filter);
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                  : isOpen
                    ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                    : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
              aria-current={({ isActive }) => isActive ? 'page' : undefined}
              onClick={handleNavClick}
            >
              <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
              {isOpen && <span className="ml-auto text-xs text-green-600 dark:text-green-400 font-medium">•</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Settings & Logout */}
      <div className="border-t border-gray-200 dark:border-gray-700 p-3 space-y-1">
        {/* Settings */}
        <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors">
          ⚙️ Settings
        </button>

        {/* Logout */}
        <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors">
          🚪 Logout
        </button>
      </div>
    </aside>
  );
}