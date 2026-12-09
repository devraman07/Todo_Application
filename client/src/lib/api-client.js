/**
 * Core API client - the single place where HTTP happens
 * Implements: base URL, credentials, auth header, 401 retry, error mapping, blob support
 */

import { ApiError } from './api-error.js';

// In-memory access token storage (never in localStorage/cookies/URLs/logs)
let accessToken = null;
let tokenExpiry = 0;
let refreshPromise = null;
let proactiveRefreshTimer = null;

// BroadcastChannel for cross-tab communication
const authChannel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('todo-auth')
  : null;

/**
 * Get the base API URL from environment
 * @returns {string}
 */
function getBaseUrl() {
  return import.meta.env.VITE_API_URL || '';
}

/**
 * Set the access token and schedule proactive refresh
 * @param {string} token - Access token
 * @param {number} expiresIn - Token lifetime in seconds
 */
export function setAccessToken(token, expiresIn) {
  accessToken = token;
  tokenExpiry = Date.now() + (expiresIn * 1000);
  scheduleProactiveRefresh(expiresIn);
}

/**
 * Clear the access token and cancel refresh timer
 */
export function clearAccessToken() {
  accessToken = null;
  tokenExpiry = 0;
  if (proactiveRefreshTimer) {
    clearTimeout(proactiveRefreshTimer);
    proactiveRefreshTimer = null;
  }
}

/**
 * Get current access token
 * @returns {string|null}
 */
export function getAccessToken() {
  return accessToken;
}

/**
 * Check if token is expired or about to expire
 * @returns {boolean}
 */
export function isTokenExpired() {
  return Date.now() >= tokenExpiry - 60000; // 60s buffer
}

/**
 * Schedule proactive token refresh ~60s before expiry
 * @param {number} expiresIn - Token lifetime in seconds
 */
function scheduleProactiveRefresh(expiresIn) {
  if (proactiveRefreshTimer) {
    clearTimeout(proactiveRefreshTimer);
  }

  // Refresh 60 seconds before expiry
  const refreshIn = Math.max((expiresIn - 60) * 1000, 1000);

  proactiveRefreshTimer = setTimeout(async () => {
    try {
      await refreshAccessToken();
    } catch (error) {
      // If proactive refresh fails, the 401 retry path will handle it
      console.warn('Proactive token refresh failed:', error.message);
    }
  }, refreshIn);
}

/**
 * Refresh access token using the refresh cookie
 * Single-flight: concurrent calls share one in-flight promise
 * @returns {Promise<{accessToken: string, expiresIn: number}>}
 */
export async function refreshAccessToken() {
  // Return existing in-flight refresh promise
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const baseUrl = getBaseUrl();
    const response = await fetch(`${baseUrl}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        // Origin header required by backend for CSRF protection
        'Origin': window.location.origin,
      },
    });

    const requestId = response.headers.get('X-Request-Id');

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = ApiError.fromResponse(response, body, requestId);
      clearAccessToken();
      throw error;
    }

    const data = await response.json();
    setAccessToken(data.accessToken, data.expiresIn);

    // Broadcast new token to other tabs (short-lived access token only)
    if (authChannel) {
      authChannel.postMessage({ type: 'token-refreshed', accessToken: data.accessToken, expiresIn: data.expiresIn });
    }

    return { accessToken: data.accessToken, expiresIn: data.expiresIn };
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

/**
 * Listen for cross-tab token refresh
 * @param {Function} callback - Called with new token data
 */
export function onCrossTabTokenRefresh(callback) {
  if (!authChannel) return () => {};

  const handler = (event) => {
    if (event.data?.type === 'token-refreshed') {
      const { accessToken: token, expiresIn } = event.data;
      setAccessToken(token, expiresIn);
      callback(token, expiresIn);
    }
  };

  authChannel.addEventListener('message', handler);
  return () => authChannel.removeEventListener('message', handler);
}

/**
 * Listen for cross-tab logout
 * @param {Function} callback - Called on logout
 */
export function onCrossTabLogout(callback) {
  if (!authChannel) return () => {};

  const handler = (event) => {
    if (event.data?.type === 'logout') {
      callback();
    }
  };

  authChannel.addEventListener('message', handler);
  return () => authChannel.removeEventListener('message', handler);
}

/**
 * Broadcast logout to other tabs
 */
export function broadcastLogout() {
  if (authChannel) {
    authChannel.postMessage({ type: 'logout' });
  }
}

/**
 * Core API request function
 * @param {string} path - API path (e.g., '/v1/tasks')
 * @param {Object} options
 * @param {string} options.method - HTTP method
 * @param {Object} options.query - Query parameters
 * @param {Object} options.body - Request body
 * @param {Object} options.headers - Extra headers
 * @param {boolean} options.auth - Whether to attach Bearer token
 * @param {AbortSignal} options.signal - Abort signal
 * @param {string} options.responseType - 'json' or 'blob'
 * @returns {Promise<any>}
 */
export async function apiRequest(path, {
  method = 'GET',
  query,
  body,
  headers = {},
  auth = true,
  signal,
  responseType = 'json',
} = {}) {
  const baseUrl = getBaseUrl();
  const url = new URL(path, baseUrl);

  // Build query string
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    }
    if (params.toString()) {
      url.search = params.toString();
    }
  }

  // Build headers
  const requestHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };

  // Attach Bearer token if auth is true and we have a token
  if (auth && accessToken) {
    requestHeaders.Authorization = `Bearer ${accessToken}`;
  }

  // Prepare fetch options
  const fetchOptions = {
    method,
    headers: requestHeaders,
    credentials: 'include', // Always send cookies for refresh token
    signal,
  };

  // Add body for non-GET requests
  if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
    fetchOptions.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url.toString(), fetchOptions);
  } catch (error) {
    // Network failure (offline, DNS, CORS)
    throw ApiError.fromNetworkError(error);
  }

  const requestId = response.headers.get('X-Request-Id');

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined;
  }

  // Handle blob responses (export)
  if (responseType === 'blob') {
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw ApiError.fromResponse(response, errorBody, requestId);
    }
    return response.blob();
  }

  // Parse JSON response
  let data;
  try {
    data = await response.json();
  } catch {
    // Invalid JSON response
    throw new ApiError({
      status: response.status,
      code: 'INVALID_JSON',
      message: 'Invalid response from server',
      requestId,
    });
  }

  // Handle non-2xx responses
  if (!response.ok) {
    const error = ApiError.fromResponse(response, data, requestId);

    // Handle 401 with refresh-and-retry (only for authenticated requests)
    if (error.isAuthError() && auth && method !== 'POST' && path !== '/v1/auth/refresh' && path !== '/v1/auth/login' && path !== '/v1/auth/register') {
      try {
        // Attempt token refresh
        await refreshAccessToken();

        // Retry original request with new token (exactly once)
        const retryHeaders = { ...requestHeaders, Authorization: `Bearer ${accessToken}` };
        const retryResponse = await fetch(url.toString(), {
          ...fetchOptions,
          headers: retryHeaders,
        });

        const retryRequestId = retryResponse.headers.get('X-Request-Id');

        if (!retryResponse.ok) {
          const retryData = await retryResponse.json().catch(() => ({}));
          const retryError = ApiError.fromResponse(retryResponse, retryData, retryRequestId);
          // Second 401 means session is truly dead
          if (retryError.isAuthError()) {
            clearAccessToken();
          }
          throw retryError;
        }

        if (retryResponse.status === 204) {
          return undefined;
        }

        if (responseType === 'blob') {
          return retryResponse.blob();
        }

        return retryResponse.json();
      } catch (retryError) {
        if (retryError instanceof ApiError) {
          throw retryError;
        }
        throw error; // Throw original error if refresh failed
      }
    }

    throw error;
  }

  // Attach requestId to response data for debugging (optional)
  if (data && typeof data === 'object') {
    data._requestId = requestId;
  }

  return data;
}

/**
 * Convenience methods
 */
export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, options) => apiRequest(path, { ...options, method: 'POST' }),
  patch: (path, options) => apiRequest(path, { ...options, method: 'PATCH' }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
};

export default apiRequest;