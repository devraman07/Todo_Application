/**
 * App entry point
 * Sets up QueryClient, AuthProvider, React Router, and global styles
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import App from './App.jsx';
import './index.css';

// Create QueryClient with contract-specified configuration
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Stale times per contract
      staleTime: 30 * 1000, // 30 seconds default
      // Retry policy: 2 retries with exponential backoff
      // But don't retry on 401, 403, 404, 400 (validation)
      retry: (failureCount, error) => {
        if (failureCount >= 2) return false;
        if (error?.status === 401 || error?.status === 403 || error?.status === 404) return false;
        if (error?.code === 'VALIDATION_FAILED') return false;
        return true;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      // Refetch on window focus for fresh data
      refetchOnWindowFocus: true,
    },
    mutations: {
      // Mutations: 0 retries by default
      // Except register and complete/reopen (handled in mutation options)
      retry: false,
    },
  },
});

// Global error handler for Sentry integration (env-gated)
queryClient.setDefaultOptions({
  queries: {
    onError: (error) => {
      // Only report unexpected errors to Sentry
      if (error?.shouldReportToSentry?.()) {
        // In production, this would send to Sentry
        // For now, log to console with requestId
        console.error('[Sentry] Unhandled error:', {
          code: error.code,
          message: error.message,
          requestId: error.requestId,
          status: error.status,
        });
      }
    },
  },
  mutations: {
    onError: (error) => {
      if (error?.shouldReportToSentry?.()) {
        console.error('[Sentry] Mutation error:', {
          code: error.code,
          message: error.message,
          requestId: error.requestId,
          status: error.status,
        });
      }
    },
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);