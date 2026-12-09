/**
 * useAuth hook - Access auth context
 * Separated from AuthContext.jsx to satisfy react-refresh/only-export-components
 */

import { useContext } from 'react';
import { AuthContext } from './auth-context.js';

/**
 * useAuth hook - Access auth context
 * @returns {Object} Auth context value
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default useAuth;