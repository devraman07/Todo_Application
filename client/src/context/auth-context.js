/**
 * AuthContext - Global authentication state context
 * This file ONLY exports the context to satisfy react-refresh/only-export-components
 */

import { createContext } from 'react';

/**
 * AuthContext - Context for authentication state and actions
 * @type {React.Context<null|Object>}
 */
export const AuthContext = createContext(null);

export default AuthContext;