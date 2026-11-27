# Frontend API Contract: Personal Todo App (v1.0)

This document defines how the React frontend calls the backend. It covers the client module, each function's inputs and outputs, the data each page sends, TanStack Query keys and cache rules, and how errors are handled.

It builds on `API_CONTRACT.md` and does not repeat every field. Where the two documents disagree, `API_CONTRACT.md` is the source of truth for the server, and this document must be updated to match.

---

## Table of Contents

- [Client Architecture](#client-architecture)
- [API Client](#api-client)
- [Token Handling](#token-handling)
- [Error Handling](#error-handling)
- [Query Keys](#query-keys)
- [Auth Calls](#auth-calls)
- [List Calls](#list-calls)
- [Task Calls](#task-calls)
- [Account Calls](#account-calls)
- [Caching and Invalidation Rules](#caching-and-invalidation-rules)
- [Optimistic Updates](#optimistic-updates)
- [Page-to-Endpoint Map](#page-to-endpoint-map)
- [Shared Validation Schemas](#shared-validation-schemas)
- [Environment Configuration](#environment-configuration)

---

## Client Architecture

```
apps/web/src/
├── lib/
│   ├── api-client.js        # fetch wrapper: base URL, headers, refresh, errors
│   └── query-keys.js        # all TanStack Query keys in one place
├── features/
│   ├── auth/api.js          # auth request functions
│   ├── lists/api.js         # list request functions
│   ├── tasks/api.js         # task request functions
│   └── account/api.js       # export and delete account
```

Rules:

- Components never call `fetch` directly. They use hooks built on the functions in `*/api.js`.
- Each `api.js` function takes plain arguments and returns parsed JSON. It does not read from the query cache or touch the UI.
- Request and response shapes are validated with the shared Zod schemas in `packages/shared` in development and test builds.

---

## API Client

`apiRequest` is the one place where HTTP happens.

### Signature

```js
apiRequest(path, {
  method = 'GET',       // GET, POST, PATCH, DELETE
  query,                // object; undefined values are dropped
  body,                 // object; serialized as JSON
  headers,              // extra headers, such as Idempotency-Key
  auth = true,          // attach the Bearer token
  signal,               // AbortSignal from TanStack Query
}) => Promise<any>
```

### Behavior

| Concern | Behavior |
| --- | --- |
| Base URL | `import.meta.env.VITE_API_URL`, for example `https://api.example.com` |
| Credentials | Every request sends `credentials: 'include'` so the refresh cookie is sent on `/v1/auth/*` |
| Content type | `Content-Type: application/json` when there is a body |
| Authorization | `Authorization: Bearer <accessToken>` when `auth` is true and a token is in memory |
| Query strings | Built with `URLSearchParams`. `undefined` and `null` values are omitted. Arrays are not used. |
| 204 responses | Return `undefined` |
| Success | Return `response.json()` |
| Non-2xx | Throw `ApiError` (see Error Handling) |
| 401 retry | If `auth` is true and the response is `401`, call `refreshAccessToken()` once and retry the original request. A second `401` throws. |
| Concurrent refresh | Only one refresh runs at a time. Other requests that hit `401` wait for it to finish. |
| Request ID | Read `X-Request-Id` from the response and attach it to the `ApiError` |

### ApiError

```js
class ApiError extends Error {
  constructor({ status, code, message, details, requestId }) { /* ... */ }
}
```

| Property | Type | Source |
| --- | --- | --- |
| `status` | number | HTTP status |
| `code` | string | `error.code` from the body, or `NETWORK_ERROR` / `UNKNOWN_ERROR` |
| `message` | string | `error.message` from the body |
| `details` | array or undefined | `error.details` (validation issues) |
| `requestId` | string or undefined | `X-Request-Id` header |

Network failures (offline, DNS, CORS) throw `ApiError` with `code: 'NETWORK_ERROR'` and `status: 0`.

---

## Token Handling

| Item | Where it lives | Lifetime |
| --- | --- | --- |
| Access token | Module-level variable in `api-client.js`, plus a React context for auth state | 15 minutes (`expiresIn: 900`) |
| Refresh token | HttpOnly cookie set by the server, invisible to JavaScript | 30 days |
| User object | TanStack Query cache under `['auth', 'me']` | Until logout or 401 after refresh fails |

**Rules**

- The access token is never written to `localStorage`, `sessionStorage`, or cookies readable by JavaScript.
- After login, register, or refresh, store `accessToken` and schedule a refresh about 60 seconds before `expiresIn` elapses. The 401 retry covers the case where the timer is late.
- On app start, call `POST /v1/auth/refresh` once before rendering protected routes. Show a full-page loader while this runs.
- Logout clears the in-memory token, calls `POST /v1/auth/logout`, and removes all cached queries.

**Cross-tab logout:** on logout, post `{ type: 'logout' }` to a `BroadcastChannel('todo-auth')`. Other tabs clear their token and cache, then redirect to `/login`.

---

## Error Handling

### Mapping error codes to UI behavior

| `ApiError.code` | Status | Frontend behavior |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | Map each `details[].field` to the form field's error. Show the summary message at the top of the form. |
| `INVALID_JSON` | 400 | Generic error toast. This indicates a client bug; report to Sentry. |
| `UNAUTHENTICATED` | 401 | Handled by the refresh-and-retry logic. If refresh fails, clear state and redirect to `/login` with `?reason=expired`. Login errors show the message inline. |
| `FORBIDDEN` | 403 | Toast with the message. For Inbox actions, the UI should already hide the control; this is a fallback. |
| `NOT_FOUND` | 404 | For detail pages, show the not-found view. For mutations, toast and invalidate the affected list. |
| `CONFLICT` | 409 | Task update: show the "changed elsewhere" dialog with a Reload button. List name: inline error on the name field. Register: "Unable to create account with these details." |
| `PAYLOAD_TOO_LARGE` | 413 | Should not occur. Toast with a generic message. |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Client bug. Report to Sentry. |
| `RATE_LIMITED` | 429 | Toast or inline message: "Too many attempts. Try again in N seconds." Use `Retry-After` when present, and disable the submit button until then. |
| `INTERNAL_ERROR` | 500 | Toast: "Something went wrong. Please try again." Report to Sentry with `requestId`. |
| `NETWORK_ERROR` | 0 | Toast: "You appear to be offline." Show the offline banner. Mutations are not retried automatically. |
| `SERVICE_UNAVAILABLE` | 503 | Toast: "The service is temporarily unavailable." Retry queries with backoff. |

### Retry policy (TanStack Query)

| Request type | Retries |
| --- | --- |
| Queries (GET) | 2 retries with exponential backoff, except for `401`, `403`, `404`, and `422`-style validation errors (no retry) |
| Mutations (POST, PATCH, DELETE) | 0 retries by default. The `register` and `complete`/`reopen` mutations may retry once, because they are idempotent or use an idempotency key. |

### Global handler

A `QueryClient` `onError` handler logs unexpected errors (`INTERNAL_ERROR`, unknown) to Sentry with `requestId`. Expected errors (validation, conflict, not-found) are not sent to Sentry.

---

## Query Keys

All keys live in `lib/query-keys.js`. Keys are arrays with the most general segment first, so a broad invalidation can match many queries.

```js
export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'],
  },
  lists: {
    all: () => ['lists'],
  },
  tasks: {
    all: () => ['tasks'],
    list: (filters) => ['tasks', 'list', filters],       // filters is a normalized object
    detail: (taskId) => ['tasks', 'detail', taskId],
    search: (q) => ['tasks', 'list', { q }],
  },
  account: {
    me: () => ['auth', 'me'],                            // same cache entry as the user
  },
};
```

**Normalization:** before building a key, filter objects are normalized: undefined fields are removed, and defaults are filled in. This keeps `{ status: 'open' }` and `{ status: 'open', sort: 'dueDate' }` from producing two different caches when they mean the same thing.

---

## Auth Calls

Functions live in `features/auth/api.js`.

### register

| Item | Value |
| --- | --- |
| Function | `register({ email, password, displayName })` |
| Endpoint | `POST /v1/auth/register` |
| Auth | No |
| Sends | `email` (string, trimmed, lowercased before sending), `password` (string), `displayName` (string, omitted if empty) |
| Returns | `{ user, accessToken, expiresIn }` |
| Side effects | Stores the access token, sets `['auth', 'me']` cache to `user`, navigates to `/today` |
| Errors shown | `VALIDATION_FAILED` (per field), `CONFLICT` (generic message), `RATE_LIMITED` |

Client-side validation runs before the call and uses the same schema as the server.

### login

| Item | Value |
| --- | --- |
| Function | `login({ email, password })` |
| Endpoint | `POST /v1/auth/login` |
| Auth | No |
| Sends | `email`, `password` |
| Returns | `{ user, accessToken, expiresIn, deletionCancelled }` |
| Side effects | Stores token, sets `me` cache, navigates to the intended route. If `deletionCancelled` is `true`, show a notice: "Your scheduled account deletion was cancelled." |
| Errors shown | `VALIDATION_FAILED`, `UNAUTHENTICATED` ("Invalid email or password."), `RATE_LIMITED` (with countdown) |

The password field is cleared after a failed login.

### refreshAccessToken

| Item | Value |
| --- | --- |
| Function | `refreshAccessToken()` |
| Endpoint | `POST /v1/auth/refresh` |
| Auth | Refresh cookie only (no Bearer header) |
| Sends | No body. The browser sends the cookie automatically. |
| Returns | `{ accessToken, expiresIn }` |
| Side effects | Replaces the stored token and reschedules the proactive refresh |
| Errors | `UNAUTHENTICATED` means the session has ended. Clear state and redirect to `/login?reason=expired`. |

### logout

| Item | Value |
| --- | --- |
| Function | `logout()` |
| Endpoint | `POST /v1/auth/logout` |
| Auth | Refresh cookie (optional) |
| Sends | No body |
| Returns | `undefined` (204) |
| Side effects | Clears the token and `queryClient.clear()`. Broadcast logout to other tabs. Navigate to `/login`. |
| Errors | Ignored. Local logout always completes, even if the request fails. |

### getMe

| Item | Value |
| --- | --- |
| Function | `getMe()` |
| Endpoint | `GET /v1/auth/me` |
| Auth | Bearer |
| Query key | `queryKeys.auth.me()` |
| Returns | `{ user }` |
| Stale time | 5 minutes |
| Errors | `UNAUTHENTICATED` triggers the refresh path before this error reaches the UI |

---

## List Calls

Functions live in `features/lists/api.js`.

### fetchLists

| Item | Value |
| --- | --- |
| Function | `fetchLists()` |
| Endpoint | `GET /v1/lists` |
| Auth | Bearer |
| Query key | `queryKeys.lists.all()` |
| Sends | Nothing |
| Returns | `{ data: List[] }` |
| Used by | Sidebar, list picker in the task form, list page header |
| Stale time | 30 seconds |

### createList

| Item | Value |
| --- | --- |
| Function | `createList({ name })` |
| Endpoint | `POST /v1/lists` |
| Sends | `name` (trimmed, 1 to 100 characters) |
| Returns | `List` |
| Invalidates | `queryKeys.lists.all()` |
| Errors shown | `VALIDATION_FAILED` (name field), `CONFLICT` ("A list with this name already exists.") |

### updateList

| Item | Value |
| --- | --- |
| Function | `updateList(listId, { name?, position? })` |
| Endpoint | `PATCH /v1/lists/:listId` |
| Sends | Path: `listId`. Body: `name` and/or `position`, only fields that changed. |
| Returns | `List` |
| Invalidates | `queryKeys.lists.all()` |
| Errors shown | `CONFLICT` (name field), `FORBIDDEN` (Inbox, should be hidden), `NOT_FOUND` (remove list from cache) |

Reordering sends one request per moved list, using the new `position` of the moved list. The UI disables reorder controls while a reorder request is in flight.

### deleteList

| Item | Value |
| --- | --- |
| Function | `deleteList(listId)` |
| Endpoint | `DELETE /v1/lists/:listId` |
| Sends | Path: `listId` |
| Returns | `{ deleted: true, movedTaskCount: number }` |
| Invalidates | `queryKeys.lists.all()` and `queryKeys.tasks.all()` |
| UI | Confirmation dialog shows the open-task count before the call. On success, toast: "List deleted. N tasks moved to Inbox." If the user is viewing this list, redirect to `/inbox`. |

---

## Task Calls

Functions live in `features/tasks/api.js`.

### fetchTasks

| Item | Value |
| --- | --- |
| Function | `fetchTasks(filters)` |
| Endpoint | `GET /v1/tasks` |
| Auth | Bearer |
| Query key | `queryKeys.tasks.list(normalizedFilters)` |
| Used with | `useInfiniteQuery` (cursor pagination) |
| Returns | `{ data: Task[], page: { limit, hasMore, nextCursor } }` |
| Stale time | 30 seconds |

**Query parameters the frontend sends**

| Parameter | Type | Sent when |
| --- | --- | --- |
| `listId` | UUID | On a list page or Inbox page |
| `status` | `open` · `completed` · `all` | Always. Default `open`. `completed` on `/completed`. |
| `due` | `today` · `overdue` · `upcoming` · `none` | On `/today`, `/overdue`, `/upcoming` |
| `date` | `YYYY-MM-DD` | Whenever `due` is sent. The user's local date. |
| `q` | string (1 to 100 characters) | On `/search` |
| `sort` | `dueDate` · `priority` · `createdAt` | From the sort control. Default `dueDate`. |
| `order` | `asc` · `desc` | From the sort control. Default `asc`. |
| `limit` | integer | Always. Fixed at 50. |
| `cursor` | string | Only when loading the next page |

**Date handling:** the frontend computes `date` from the browser's local time zone (`YYYY-MM-DD`) and passes it on every request that uses `due`. It is recomputed at midnight, so a page left open overnight doesn't show yesterday's "today."

**Infinite query behavior**

- `getNextPageParam` returns `lastPage.page.nextCursor` when `hasMore` is `true`, and `undefined` otherwise.
- "Load more" button calls `fetchNextPage()`. It is disabled while fetching.

### fetchTask

| Item | Value |
| --- | --- |
| Function | `fetchTask(taskId)` |
| Endpoint | `GET /v1/tasks/:taskId` |
| Query key | `queryKeys.tasks.detail(taskId)` |
| Returns | `Task` |
| Used by | Task detail panel when opened directly by URL |
| Errors | `NOT_FOUND` shows the not-found state in the panel |

### createTask

| Item | Value |
| --- | --- |
| Function | `createTask(input, { idempotencyKey })` |
| Endpoint | `POST /v1/tasks` |
| Headers | `Idempotency-Key: <uuid generated per form submission>` |
| Sends | `title` (required, trimmed), `notes` (optional, `null` if empty), `priority` (0, 1, or 2), `dueDate` (`YYYY-MM-DD` or `null`), `listId` (UUID; omit to use Inbox) |
| Returns | `Task` |
| Invalidates | `queryKeys.tasks.all()` and `queryKeys.lists.all()` (counts change) |
| Errors shown | `VALIDATION_FAILED` (per field), `NOT_FOUND` (list no longer exists; refresh lists) |

**Idempotency key:** generated once when the form opens, not on each click. A retry after a network failure sends the same key and gets the original task back, so no duplicate is created.

**Quick-add:** the quick-add field sends only `title`, plus `listId` when on a list page. Other fields use defaults.

### updateTask

| Item | Value |
| --- | --- |
| Function | `updateTask(taskId, changes, { version })` |
| Endpoint | `PATCH /v1/tasks/:taskId` |
| Sends | Path: `taskId`. Body: only the changed fields, plus `version` from the last loaded task. |
| Returns | `Task` (with the new `version`) |
| Invalidates | `queryKeys.tasks.detail(taskId)`, `queryKeys.tasks.all()`, and `queryKeys.lists.all()` if `listId` changed |
| Errors shown | `VALIDATION_FAILED`, `CONFLICT` (show the "changed elsewhere" dialog with Reload), `NOT_FOUND` |

**Version handling:** the frontend always sends the `version` it last received for that task. After a successful update, it replaces the cached task (including the new `version`) so the next edit uses the correct value.

**Clearing fields:** an empty notes input sends `notes: null`. A cleared date input sends `dueDate: null`. Omitting a field leaves it unchanged.

### completeTask

| Item | Value |
| --- | --- |
| Function | `completeTask(taskId)` |
| Endpoint | `POST /v1/tasks/:taskId/complete` |
| Sends | Path: `taskId`. No body. |
| Returns | `Task` |
| Optimistic | Yes (see Optimistic Updates) |
| Invalidates | `queryKeys.lists.all()` (counts), `queryKeys.tasks.all()` on settle |
| Retries | One retry allowed, since the endpoint is idempotent |

### reopenTask

| Item | Value |
| --- | --- |
| Function | `reopenTask(taskId)` |
| Endpoint | `POST /v1/tasks/:taskId/reopen` |
| Sends | Path: `taskId`. No body. |
| Returns | `Task` |
| Optimistic | Yes |
| Invalidates | Same as `completeTask` |
| Retries | One retry allowed |

### deleteTask

| Item | Value |
| --- | --- |
| Function | `deleteTask(taskId)` |
| Endpoint | `DELETE /v1/tasks/:taskId` |
| Sends | Path: `taskId` |
| Returns | `undefined` (204) |
| Optimistic | Yes: the row is removed from every cached list, and restored if the request fails |
| Invalidates | `queryKeys.tasks.all()` and `queryKeys.lists.all()` on settle |

---

## Account Calls

Functions live in `features/account/api.js`.

### exportAccount

| Item | Value |
| --- | --- |
| Function | `exportAccount()` |
| Endpoint | `GET /v1/account/export` |
| Auth | Bearer |
| Sends | Nothing |
| Returns | Blob (the JSON file), not parsed JSON |
| Side effects | Creates an object URL, triggers a download with the filename from `Content-Disposition` (fallback `todo-export.json`), then revokes the URL |
| Errors shown | `RATE_LIMITED` ("You can export again in N minutes."), `INTERNAL_ERROR` |

`apiRequest` needs a `responseType: 'blob'` option for this call. Parsing JSON for an export would make it slower and would lose the original file.

### deleteAccount

| Item | Value |
| --- | --- |
| Function | `deleteAccount({ password, confirmation })` |
| Endpoint | `DELETE /v1/account` |
| Sends | Body: `password` (string), `confirmation` (must be `"DELETE"`) |
| Returns | `{ scheduledDeletionAt, message }` |
| Side effects | Clears the token and cache, broadcasts logout, navigates to `/login` with a notice showing `scheduledDeletionAt` |
| Errors shown | `VALIDATION_FAILED` (confirmation), `UNAUTHENTICATED` ("Password is incorrect.") |

The confirmation input sends the literal string the user typed. The button stays disabled until the value equals `DELETE`, but the server still validates it.

---

## Caching and Invalidation Rules

| Data | Stale time | Refetch on window focus | Notes |
| --- | --- | --- | --- |
| `auth.me` | 5 min | Yes | Cleared on logout |
| `lists.all` | 30 s | Yes | Source for sidebar counts |
| `tasks.list(*)` | 30 s | Yes | Infinite queries; each filter combination is its own cache entry |
| `tasks.detail(id)` | 30 s | No | Updated directly after edits |

**Invalidation matrix**

| Action | Invalidate |
| --- | --- |
| Create list, rename list, reorder list | `lists.all` |
| Delete list | `lists.all`, `tasks.all` |
| Create task | `tasks.all`, `lists.all` |
| Update task (not list) | `tasks.detail(id)`, `tasks.all` |
| Update task (list changed) | `tasks.detail(id)`, `tasks.all`, `lists.all` |
| Complete or reopen | `lists.all`, `tasks.all` (on settle) |
| Delete task | `tasks.all`, `lists.all` |

Invalidate the smallest set that is correct. For example, a rename does not touch task queries, because task responses don't contain list names. In smart views the list name is shown, so the frontend includes `listName` from the `lists.all` cache when rendering, not from the task response.

---

## Optimistic Updates

Used for complete, reopen, and delete, where the UI should respond immediately. Create and update wait for the server, because the server assigns IDs and versions.

**Pattern for complete and reopen**

1. `onMutate`: cancel in-flight queries for `tasks.all`. Snapshot every cached task list. Set `completedAt` on the task in each cache (now or `null`).
2. `onError`: restore the snapshots. Show a toast: "Couldn't update task. Please try again."
3. `onSuccess`: replace the task in each cache with the server response. This updates `version` and `completedAt` to the server's values.
4. `onSettled`: invalidate `lists.all` so sidebar counts refresh.

**Pattern for delete**

1. `onMutate`: cancel queries, snapshot caches, remove the task from every cached list.
2. `onError`: restore snapshots. Toast: "Couldn't delete task."
3. `onSettled`: invalidate `tasks.all` and `lists.all`.

**Completion animation:** the row stays visible for 300 ms after completion, then moves to the completed section. If `prefers-reduced-motion` is set, the move is immediate.

---

## Page-to-Endpoint Map

| Page | Route | Endpoints called | Query key |
| --- | --- | --- | --- |
| Register | `/register` | `POST /v1/auth/register` | None (mutation) |
| Login | `/login` | `POST /v1/auth/login` | None (mutation) |
| App start (any protected route) | n/a | `POST /v1/auth/refresh`, `GET /v1/auth/me` | `auth.me` |
| Today | `/today` | `GET /v1/lists`, `GET /v1/tasks?due=today&date=…&status=open` | `lists.all`, `tasks.list({due:'today', …})` |
| Upcoming | `/upcoming` | `GET /v1/tasks?due=upcoming&date=…&status=open` | `tasks.list({due:'upcoming', …})` |
| Overdue | `/overdue` | `GET /v1/tasks?due=overdue&date=…&status=open` | `tasks.list({due:'overdue', …})` |
| Inbox | `/inbox` | `GET /v1/lists`, `GET /v1/tasks?listId=<inbox>&status=open` | `lists.all`, `tasks.list({listId})` |
| List | `/lists/:listId` | `GET /v1/lists`, `GET /v1/tasks?listId=…` | Same as Inbox |
| Completed | `/completed` | `GET /v1/tasks?status=completed` | `tasks.list({status:'completed'})` |
| Search | `/search?q=` | `GET /v1/tasks?q=…&status=all` | `tasks.list({q})` |
| Settings | `/settings` | `GET /v1/auth/me`, `GET /v1/account/export`, `DELETE /v1/account` | `auth.me` |
| Sidebar (every protected page) | n/a | `GET /v1/lists` | `lists.all` |

**Notes**

- `GET /v1/lists` runs once and is shared by every page. The sidebar, list picker, and count badges all read the same cache entry.
- To render the list name in smart views, the frontend joins `tasks` with `lists.all` by `listId`. A missing list (for example, after deletion, before refetch) shows "Unknown list" and triggers a refetch.
- Search uses `status=all` so completed matches appear too. The UI labels them.

---

## Shared Validation Schemas

These Zod schemas live in `packages/shared/src/schemas`. The frontend uses them for forms; the backend uses them for requests. Responses are checked in development and test builds only.

| Schema | Used for | Key rules |
| --- | --- | --- |
| `registerSchema` | Register form | Email format; password 12 to 72 bytes; optional display name 1 to 100 |
| `loginSchema` | Login form | Email format; password non-empty, up to 72 bytes |
| `listNameSchema` | Create and rename list | Trimmed; 1 to 100 characters |
| `taskCreateSchema` | Create task | Title 1 to 255; notes up to 5000 or null; priority 0 to 2; date format or null; optional UUID list |
| `taskUpdateSchema` | Edit task | Same fields, all optional; optional `version`; at least one field |
| `taskQuerySchema` | Building task query strings | Enum and date rules from the API contract |
| `deleteAccountSchema` | Delete account form | Password non-empty; confirmation exactly `DELETE` |

The frontend never creates a request body by hand. It parses form values through the matching schema first, so validation errors and payloads stay consistent.

---

## Environment Configuration

| Variable | Example | Used by |
| --- | --- | --- |
| `VITE_API_URL` | `https://api.example.com` | `apiRequest` base URL |
| `VITE_SENTRY_DSN` | `https://...@sentry.io/...` | Error reporting |
| `VITE_APP_ENV` | `production` | Enables response validation in non-production builds |

Frontend environment variables are public. They must never contain secrets.

**Local development:** Vite's dev server proxies `/v1` and `/health` to the local API, so the refresh cookie is same-site during development. In that setup `VITE_API_URL` is left empty and calls use relative paths.