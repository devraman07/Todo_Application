/**
 * Main App component with routing
 */

import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/useAuth.js';
import { Layout } from './components/layout/Layout.jsx';
import { LoadingPage } from './pages/LoadingPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { UpcomingPage } from './pages/UpcomingPage.jsx';
import { OverduePage } from './pages/OverduePage.jsx';
import { InboxPage } from './pages/InboxPage.jsx';

import { CompletedPage } from './pages/CompletedPage.jsx';
import { SearchPage } from './pages/SearchPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

/**
 * Protected route wrapper - requires authentication
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <LoadingPage />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

/**
 * Public route wrapper - redirects authenticated users
 */
function PublicRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <LoadingPage />;
  }

  if (isAuthenticated) {
    return <Navigate to="/today" replace />;
  }

  return children;
}

function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route
        path="/register"
        element={
          <PublicRoute>
            <RegisterPage />
          </PublicRoute>
        }
      />
      <Route
        path="/login"
        element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        }
      />

      {/* Protected routes with layout */}
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/today" element={<TodayPage />} />
        <Route path="/upcoming" element={<UpcomingPage />} />
        <Route path="/overdue" element={<OverduePage />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/categories/:category" element={<InboxPage />} />
        <Route path="/completed" element={<CompletedPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route index element={<Navigate to="/today" replace />} />
      </Route>

      {/* 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;