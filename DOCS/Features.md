# Features: Personal Todo App (v1.0)

This checklist tracks every feature in v1.0, split into frontend and backend. Tick a box when the feature is built **and** its tests pass.

**Status legend**

- `[ ]` not started
- `[x]` done (implemented, tested, reviewed)

**Definition of done** for any item:

1. Implemented in the correct module (`features/` on the frontend, `modules/` on the backend)
2. Validated with the shared Zod schema
3. Unit or API tests written and passing
4. Keyboard usable and screen reader labeled (for UI items)
5. Errors shown to the user or returned in the standard error format

---

## Table of Contents

- [Frontend](#frontend)
  - [Pages and Routes](#pages-and-routes)
  - [Authentication UI](#authentication-ui)
  - [App Shell and Navigation](#app-shell-and-navigation)
  - [Lists](#lists)
  - [Tasks](#tasks)
  - [Filtering, Search, and Sorting](#filtering-search-and-sorting)
  - [Account Settings](#account-settings)
  - [States, Feedback, and Errors](#states-feedback-and-errors)
  - [Accessibility](#accessibility-frontend)
  - [Responsive and PWA](#responsive-and-pwa)
- [Backend](#backend)
  - [Server Foundation](#server-foundation)
  - [Authentication](#authentication-backend)
  - [Lists API](#lists-api)
  - [Tasks API](#tasks-api)
  - [Account API](#account-api)
  - [Background Jobs](#background-jobs)
  - [Health and Operations](#health-and-operations)
- [Cross-cutting Quality](#cross-cutting-quality)
- [Out of Scope for v1.0](#out-of-scope-for-v10)

---

# Frontend

## Pages and Routes

| Route | Page | Auth | Status |
| --- | --- | --- | --- |
| `/register` | Create account | Public | - [ ] |
| `/login` | Log in | Public | - [ ] |
| `/` | Redirects to `/today` | Protected | - [ ] |
| `/today` | Open tasks due today or overdue, across all lists | Protected | - [ ] |
| `/upcoming` | Open tasks due in the future, grouped by date | Protected | - [ ] |
| `/overdue` | Open tasks past due | Protected | - [ ] |
| `/inbox` | Tasks in Inbox (default list) | Protected | - [ ] |
| `/lists/:listId` | Tasks in one custom list | Protected | - [ ] |
| `/completed` | Completed tasks, newest first | Protected | - [ ] |
| `/search?q=` | Title search results | Protected | - [ ] |
| `/settings` | Account info, export data, delete account | Protected | - [ ] |
| `*` | 404 page with link back to `/today` | Public | - [ ] |

- [ ] Route guard redirects logged-out users to `/login` and remembers the intended destination
- [ ] Logged-in users visiting `/login` or `/register` are redirected to `/today`
- [ ] Each page sets a unique document title (for example, "Work · Todo")
- [ ] Browser back and forward buttons work on all routes

## Authentication UI

### Register page
- [ ] Email, password, and optional display name fields with labels
- [ ] Client-side validation matches the backend Zod schema (email format, password 12 to 72 bytes)
- [ ] Password strength hint shown before submit, with a show/hide toggle
- [ ] Notice stating that there is no password recovery in v1.0 (see TECH_STACK.md)
- [ ] Duplicate email shows a clear, non-revealing message
- [ ] Success logs the user in and goes to `/today`
- [ ] Submit button disabled while the request is in flight; no double submit

### Login page
- [ ] Email and password fields with labels and autocomplete attributes
- [ ] Generic error message on failure ("Invalid email or password")
- [ ] Rate-limit error shows how long to wait
- [ ] Success stores the access token in memory and goes to the intended page
- [ ] Link to the register page

### Session handling
- [ ] On app load, silently call `/v1/auth/refresh` to restore the session from the refresh cookie
- [ ] Access token kept in memory only, never in localStorage or sessionStorage
- [ ] Automatic retry with a new access token when an API call returns `401`
- [ ] If refresh fails, the user is sent to `/login` with a message ("Your session expired")
- [ ] Logout button clears in-memory state and TanStack Query cache, then calls `/v1/auth/logout`
- [ ] Logging out in one tab logs out other tabs (via `BroadcastChannel`)

## App Shell and Navigation

- [ ] Sidebar with smart views: Today, Upcoming, Overdue, Inbox, Completed
- [ ] Sidebar section listing custom lists in position order, each with an open-task count
- [ ] Active route highlighted, with `aria-current="page"`
- [ ] Header with search field, user menu (Settings, Log out), and the app name
- [ ] Mobile layout: sidebar collapses into a drawer with a menu button; focus is trapped while open and returned on close
- [ ] Skip link to main content as the first focusable element
- [ ] Global "New task" button available on every protected page

## Lists

- [ ] "New list" action in the sidebar opens a dialog with a name field
- [ ] Name validation: required, 1 to 100 characters, unique (case-insensitive) for the user
- [ ] Rename list from the list's menu, with inline or dialog editing
- [ ] Delete list from the list's menu, with a confirmation dialog stating that its tasks will move to Inbox and showing the count
- [ ] Inbox cannot be renamed or deleted; its menu items are hidden
- [ ] Reorder lists in the sidebar (move up and down buttons; drag-and-drop optional)
- [ ] List page header shows list name, open-task count, and completed-task count
- [ ] List pages show an empty state with a call to action ("Add your first task")

## Tasks

### Task creation
- [ ] "New task" button opens a form (dialog on desktop, full-screen sheet on mobile)
- [ ] Fields: title (required, max 255), notes (optional, max 5000), list (defaults to current list or Inbox), due date (date picker plus text entry), priority (Low, Medium, High)
- [ ] Quick-add field at the top of each task list: type a title and press Enter to create with defaults
- [ ] Title validation errors appear next to the field and are announced to screen readers
- [ ] New task appears in the list immediately (optimistic update), and rolls back with a message if the request fails
- [ ] Keyboard shortcut to open the form (for example, `N`), documented in the help text

### Task list
- [ ] Each row shows: checkbox, title, list name (in smart views), due date, priority label, and notes indicator
- [ ] Priority shown as text and icon, never color alone
- [ ] Overdue due dates are marked with text ("Overdue by 2 days"), not color alone
- [ ] Completed tasks show a strikethrough and a completion date
- [ ] Clicking a row opens the task detail panel
- [ ] Empty states for each view (for example, "Nothing due today")

### Completing and reopening
- [ ] Checkbox marks a task complete; the row animates out or moves to the Completed section
- [ ] Checking a completed task reopens it
- [ ] Completion is optimistic, with rollback and an error message on failure
- [ ] Screen reader announcement on change ("Task completed" / "Task reopened")

### Task detail and editing
- [ ] Detail panel (or page on mobile) shows all fields
- [ ] Every field editable inline or through an edit form
- [ ] Changing the list moves the task
- [ ] Clearing the due date is possible with a "No date" option
- [ ] Save sends the task's current `version`; a `409 CONFLICT` shows "This task was changed elsewhere" with a reload action
- [ ] Unsaved changes prompt before closing the panel
- [ ] Delete button with a confirmation dialog

### Task deletion
- [ ] Delete from the row menu or detail panel
- [ ] Confirmation dialog names the task
- [ ] Removed from the list immediately; restored with an error message if the request fails

## Filtering, Search, and Sorting

- [ ] Title search in the header; results appear on `/search?q=` with a debounced query (300 ms)
- [ ] Empty search results show a message with the query repeated
- [ ] Sort control on list views: due date, priority, created date; ascending or descending
- [ ] Sort and filter choices are kept in the URL query string, so links and reloads preserve them
- [ ] Show or hide completed tasks toggle on list views
- [ ] "Load more" button or infinite scroll using cursor pagination (50 per page)
- [ ] Keyboard shortcut to focus search (for example, `/`)

## Account Settings

- [ ] Shows email, display name, and account creation date (read-only except display name)
- [ ] Edit display name with save and cancel
- [ ] "Export my data" button downloads a JSON file with profile, lists, and tasks
- [ ] Export shows progress and an error message on failure
- [ ] "Delete account" opens a dialog that requires the current password and typing `DELETE`
- [ ] After deletion is scheduled, the user is logged out and shown the scheduled date
- [ ] Logging in again before the scheduled date cancels deletion, with a visible notice

## States, Feedback, and Errors

- [ ] Loading skeletons for lists and task rows (not a blank page)
- [ ] Toast notifications for success and failure of actions, announced via an `aria-live` region
- [ ] Error boundary around each page; a "Try again" button and a link to `/today`
- [ ] Network-offline banner when the browser is offline; actions are disabled with an explanation
- [ ] Retry button on failed queries
- [ ] Global handler for `500` responses shows a friendly message and reports to Sentry
- [ ] Forms preserve user input after a failed submit

## Accessibility (Frontend)

- [ ] All interactive elements reachable and operable by keyboard
- [ ] Visible focus indicator on every focusable element
- [ ] Dialogs (Radix) trap focus, close on Escape, and return focus to the trigger
- [ ] Form fields have associated labels and error messages linked with `aria-describedby`
- [ ] Color contrast of at least 4.5:1 for body text
- [ ] Respects `prefers-reduced-motion`
- [ ] Layout works at 200% browser zoom without horizontal scrolling
- [ ] Automated axe checks pass on every page in Playwright
- [ ] Manual screen reader pass (VoiceOver or NVDA) completed for register, login, task creation, completion, and deletion flows

## Responsive and PWA

- [ ] Layout tested at 320 px, 768 px, and 1280 px widths
- [ ] Touch targets at least 44 by 44 px
- [ ] Web app manifest with name, icons, theme color, and display `standalone`
- [ ] Installable on Chrome and Safari where supported
- [ ] Favicon and Apple touch icon set

---

# Backend

## Server Foundation

- [ ] Express 5 app bootstrap with configuration loaded from environment variables
- [ ] Startup fails fast if required variables are missing or invalid (for example, `JWT_SECRET` shorter than 32 bytes)
- [ ] `helmet` security headers, including HSTS and a Content Security Policy
- [ ] CORS allows only the configured frontend origin, with credentials enabled
- [ ] JSON body parser with a 100 KB size limit
- [ ] `cookie-parser` for the refresh token cookie
- [ ] Request ID generated per request, returned in the `X-Request-Id` response header, and included in every log line and error response
- [ ] `pino-http` request logging with sensitive headers and cookies redacted
- [ ] Zod validation middleware for `body`, `params`, and `query`
- [ ] Central error handler producing the standard error format
- [ ] Unknown routes return `404 NOT_FOUND` in the standard format
- [ ] Graceful shutdown on `SIGTERM`: stop accepting connections, finish in-flight requests, close the database pool
- [ ] Sentry error reporting for unhandled errors, with user IDs and secrets excluded

## Authentication (Backend)

Endpoints live under `/v1/auth`.

| Endpoint | Status | Notes |
| --- | --- | --- |
| `POST /v1/auth/register` | - [ ] | Creates the user and the Inbox list in one transaction. Account is active immediately (no email). |
| `POST /v1/auth/login` | - [ ] | Verifies bcrypt hash; returns access token and sets refresh cookie |
| `POST /v1/auth/refresh` | - [ ] | Rotates refresh token; detects reuse and revokes the family |
| `POST /v1/auth/logout` | - [ ] | Revokes the current family and clears the cookie |
| `GET /v1/auth/me` | - [ ] | Returns the current user for a valid access token |

**Registration**
- [ ] Email normalized (trimmed, lowercased) and validated
- [ ] Password 12 to 72 bytes, checked against a common-password list
- [ ] Password hashed with bcrypt, cost factor 12
- [ ] Duplicate email returns `409 CONFLICT` with a neutral message
- [ ] Creates the system Inbox list in the same transaction
- [ ] Rate limited per IP (for example, 10 requests per hour)

**Login**
- [ ] Unknown email and wrong password return the same error and similar timing
- [ ] Rate limited per IP and per account (5 failed attempts per 15 minutes, then a progressive delay)
- [ ] Access token: JWT, HS256, 15 minutes, with `sub`, `iat`, `exp`, `iss`, `aud`
- [ ] Refresh token: 256-bit random value; only its SHA-256 hash is stored
- [ ] Refresh cookie: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/v1/auth`, 30-day expiry
- [ ] Blocked when `deleted_at` is set, unless the login clears a pending deletion

**Refresh and logout**
- [ ] Rotation: old token revoked, new token issued in the same family
- [ ] Reuse of a revoked token revokes every token in the family and returns `401`
- [ ] Refresh requires a valid `Origin` header matching the allowed frontend origin
- [ ] Logout is idempotent: calling it twice returns `204` both times

**Authentication middleware**
- [ ] Verifies the JWT signature, `iss`, `aud`, and `exp`
- [ ] Attaches `req.user.id` from `sub` only; never trusts `userId` from the request body or query
- [ ] Loads the user and rejects accounts that are deleted or pending deletion
- [ ] Returns `401 UNAUTHENTICATED` with no detail about why

## Lists API

| Endpoint | Status | Notes |
| --- | --- | --- |
| `GET /v1/lists` | - [ ] | All lists with open and completed counts, sorted by position |
| `POST /v1/lists` | - [ ] | Create a custom list |
| `PATCH /v1/lists/:listId` | - [ ] | Rename or reorder |
| `DELETE /v1/lists/:listId` | - [ ] | Move tasks to Inbox, then delete, in one transaction |

- [ ] Name trimmed; 1 to 100 characters; unique per user (case-insensitive) with `409 CONFLICT` on duplicates
- [ ] Inbox cannot be renamed or deleted (`403 FORBIDDEN`)
- [ ] Deleting a list returns `movedTaskCount`
- [ ] Every query filters by `user_id` from the token
- [ ] Another user's list ID returns `404 NOT_FOUND`
- [ ] Position update keeps positions consistent (no duplicates after a move)

## Tasks API

| Endpoint | Status | Notes |
| --- | --- | --- |
| `GET /v1/tasks` | - [ ] | Filter, search, sort, paginate |
| `POST /v1/tasks` | - [ ] | Create; supports `Idempotency-Key` |
| `GET /v1/tasks/:taskId` | - [ ] | Single task |
| `PATCH /v1/tasks/:taskId` | - [ ] | Partial update with optional `version` |
| `POST /v1/tasks/:taskId/complete` | - [ ] | Sets `completedAt` |
| `POST /v1/tasks/:taskId/reopen` | - [ ] | Clears `completedAt` |
| `DELETE /v1/tasks/:taskId` | - [ ] | Permanent delete |

**Listing and filtering**
- [ ] Query: `listId`, `status` (`open`, `completed`, `all`), `due` (`today`, `overdue`, `upcoming`, `none`), `q` (title search), `sort` (`dueDate`, `priority`, `createdAt`), `order`, `limit` (max 100), `cursor`
- [ ] Invalid query values return `400 VALIDATION_FAILED` with field details
- [ ] Cursor pagination with keyset ordering and a stable `id` tie-breaker
- [ ] `page.hasMore` and `page.nextCursor` returned
- [ ] Nulls in `dueDate` sort last
- [ ] Title search uses the full-text index with `plainto_tsquery`

**Creating**
- [ ] Title required, 1 to 255 characters, trimmed, not blank
- [ ] Notes up to 5000 characters
- [ ] Priority is 0, 1, or 2 (default 1)
- [ ] Due date is a valid `YYYY-MM-DD` date
- [ ] `listId` must belong to the user; omitted means Inbox
- [ ] `Idempotency-Key` header: a retry with the same key and user returns the original `201` response instead of a duplicate
- [ ] Returns `201` with the full task object

**Updating**
- [ ] Partial updates; only sent fields change
- [ ] `dueDate: null` clears the date
- [ ] Moving a task to another list checks list ownership
- [ ] Optional `version` in the body; a mismatch returns `409 CONFLICT`
- [ ] Each successful update increments `version` and `updatedAt`
- [ ] Changing `title` or `notes` does not change completion state

**Completing and reopening**
- [ ] `complete` on an already completed task returns `200` with the existing state (idempotent)
- [ ] `reopen` on an open task returns `200` (idempotent)
- [ ] Both update `version`

**Deleting**
- [ ] Hard delete scoped to the user
- [ ] Returns `204`
- [ ] Deleting another user's task returns `404`

## Account API

| Endpoint | Status | Notes |
| --- | --- | --- |
| `GET /v1/account/export` | - [ ] | Streams a JSON file with profile, lists, and tasks |
| `DELETE /v1/account` | - [ ] | Requires password and `"DELETE"` confirmation; schedules deletion |

**Export**
- [ ] Includes user profile (no password hash, no token data), all lists, and all tasks
- [ ] Sent with `Content-Disposition: attachment` and a date-stamped filename
- [ ] Rate limited (for example, 5 exports per hour per user)
- [ ] Streamed, so large accounts don't load fully into memory

**Deletion**
- [ ] Requires the current password (verified with bcrypt) and `confirmation: "DELETE"`
- [ ] Sets `deleted_at`; returns `202` with `scheduledDeletionAt` 14 days out
- [ ] Revokes all refresh tokens for the user
- [ ] Login before the deadline clears `deleted_at` and returns a notice
- [ ] Repeated requests return the existing scheduled date instead of resetting it

## Background Jobs

Jobs run on a schedule using a Postgres-backed approach (no separate queue in v1.0).

- [ ] **Hard-delete accounts:** permanently deletes users where `deleted_at` is older than 14 days; cascades remove all their data
- [ ] **Clean refresh tokens:** deletes tokens expired or revoked more than 30 days ago
- [ ] Each job logs its counts and runs idempotently
- [ ] Each job can be run manually from a script for testing
- [ ] Jobs use a lock (Postgres advisory lock) so two instances don't run the same job at once

## Health and Operations

- [ ] `GET /health/live` returns `200` while the process is running
- [ ] `GET /health/ready` runs `select 1` through the pool and returns `200` or `503`
- [ ] Health endpoints are excluded from rate limiting and request logging noise
- [ ] Uptime monitor configured on `/health/ready`
- [ ] Sentry alert on error-rate spikes
- [ ] Rate limits configured per endpoint group (auth, export, general API)

---

# Cross-cutting Quality

- [ ] Every endpoint has an API test covering success, validation failure, unauthenticated access, and cross-user access returning `404`
- [ ] Every protected query filters by `user_id` (checked in code review)
- [ ] E2E test: register, create list, create task, complete task, search, export, delete account
- [ ] E2E test: refresh session after page reload
- [ ] Accessibility test (axe) passes on every page
- [ ] `npm audit` clean of high and critical issues
- [ ] Lint and format checks pass in CI
- [ ] Coverage at least 80% for backend service code
- [ ] `docs/` updated when an endpoint or schema changes

---

# Out of Scope for v1.0

These are intentionally excluded. Do not build them in v1.0.

- [ ] Email verification (replaced by the future notification system)
- [ ] Password reset (depends on email)
- [ ] Deletion confirmation emails
- [ ] Reminders and push notifications
- [ ] Recurring tasks
- [ ] Subtasks and tags
- [ ] Sharing and collaboration
- [ ] Offline support and local sync
- [ ] Native mobile apps
- [ ] Expense tracker (planned for v2)
- [ ] TypeScript migration
- [ ] Admin panel and roles