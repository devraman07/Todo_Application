/**
 * AuthContext - Global authentication state management
 * Provides user, login, logout, and session initialization
 */

import { useState, useEffect, useCallback } from 'react';
import { apiRequest, clearAccessToken, setAccessToken, refreshAccessToken, onCrossTabTokenRefresh, onCrossTabLogout, broadcastLogout } from '../lib/api-client.js';
import { queryKeys } from '../lib/query-keys.js';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './auth-context.js';

/**
 * Internal logout handler - clears local state
 */
const handleLogout = (queryClient) => {
  clearAccessToken();
  queryClient.clear(); // Clear all cached queries
  broadcastLogout();
};

/**
 * AuthProvider - Wraps the app and manages auth state
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @returns {JSX.Element}
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const queryClient = useQueryClient();

  // Initialize auth on app start
  const initializeAuth = useCallback(async () => {
    try {
      setIsRefreshing(true);
      // Try to refresh token and get user
      await refreshAccessToken();
      const data = await apiRequest('/v1/auth/me');
      setUser(data.user);
      // Cache the user in TanStack Query
      queryClient.setQueryData(queryKeys.auth.me(), data.user);
    } catch {
      // Refresh failed - user is logged out
      clearAccessToken();
      setUser(null);
      queryClient.setQueryData(queryKeys.auth.me(), null);
    } finally {
      setIsInitializing(false);
      setIsRefreshing(false);
    }
  }, [queryClient]);

  // Set up cross-tab listeners and initialize auth
  useEffect(() => {
    const unsubscribeTokenRefresh = onCrossTabTokenRefresh((token, expiresIn) => {
      setAccessToken(token, expiresIn);
    });

    const unsubscribeLogout = onCrossTabLogout(() => {
      handleLogout(queryClient);
    });

    // Initialize auth asynchronously to avoid synchronous setState in effect
    const initAuth = async () => {
      await initializeAuth();
    };
    initAuth();

    return () => {
      unsubscribeTokenRefresh();
      unsubscribeLogout();
    };
  }, [initializeAuth, queryClient]);

  /**
   * Register a new user
   * @param {Object|string} arg1 - Credentials object { email, password, displayName } or name/email
   * @param {string} [arg2] - Email
   * @param {string} [arg3] - Password
   * @returns {Promise<Object>} - { user, accessToken, expiresIn }
   */
  const register = useCallback(async (arg1, arg2, arg3) => {
    let email, password, displayName;
    if (typeof arg1 === 'object' && arg1 !== null) {
      email = arg1.email;
      password = arg1.password;
      displayName = arg1.displayName || arg1.name;
    } else {
      if (arg3 !== undefined) {
        displayName = arg1;
        email = arg2;
        password = arg3;
      } else {
        email = arg1;
        password = arg2;
      }
    }

    const data = await apiRequest('/v1/auth/register', {
      method: 'POST',
      auth: false,
      body: {
        email: email?.trim().toLowerCase(),
        password,
        displayName: displayName?.trim() || undefined,
      },
    });

    setAccessToken(data.accessToken, data.expiresIn);
    setUser(data.user);
    queryClient.setQueryData(queryKeys.auth.me(), data.user);

    return data;
  }, [queryClient]);

  /**
   * Login with email and password
   * @param {Object|string} arg1 - Credentials object { email, password } or email string
   * @param {string} [arg2] - Password string if arg1 is email
   * @returns {Promise<Object>} - { user, accessToken, expiresIn, deletionCancelled }
   */
  const login = useCallback(async (arg1, arg2) => {
    let email, password;
    if (typeof arg1 === 'object' && arg1 !== null) {
      email = arg1.email;
      password = arg1.password;
    } else {
      email = arg1;
      password = arg2;
    }

    const data = await apiRequest('/v1/auth/login', {
      method: 'POST',
      auth: false,
      body: {
        email: email?.trim().toLowerCase(),
        password,
      },
    });

    setAccessToken(data.accessToken, data.expiresIn);
    setUser(data.user);
    queryClient.setQueryData(queryKeys.auth.me(), data.user);

    return data;
  }, [queryClient]);

  /**
   * Logout the current user
   * Clears token, cache, and broadcasts to other tabs
   */
  const logout = useCallback(async () => {
    try {
      // Call logout endpoint (ignore errors)
      await apiRequest('/v1/auth/logout', {
        method: 'POST',
        // Auth is optional for logout - cookie will be sent anyway
      });
    } catch (error) {
      // Ignore logout errors - local logout always completes
      console.warn('Logout request failed:', error.message);
    } finally {
      handleLogout(queryClient);
    }
  }, [queryClient]);

  /**
   * Update user profile (displayName, etc.)
   * @param {Object} updates - User updates
   * @returns {Promise<Object>} Updated user
   */
  const updateUser = useCallback(async (updates) => {
    const data = await apiRequest('/v1/auth/me', {
      method: 'PATCH',
      body: updates,
    });
    setUser(data.user);
    queryClient.setQueryData(queryKeys.auth.me(), data.user);
    return data.user;
  }, [queryClient]);

  // Get current user from cache if not in state
  const currentUser = user || queryClient.getQueryData(queryKeys.auth.me());

  const value = {
    user: currentUser,
    isAuthenticated: !!currentUser,
    isInitializing,
    isRefreshing,
    register,
    login,
    logout,
    updateUser,
    initializeAuth,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

