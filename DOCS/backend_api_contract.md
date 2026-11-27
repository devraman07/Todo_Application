# API Contract: Personal Todo App (v1.0)

Base URL: `https://api.<your-domain>/v1` (operational endpoints live at the root, without `/v1`)

This document defines every v1.0 endpoint: its purpose, request and response bodies, status codes, and errors. It matches `FEATURES.md` and `TECH_STACK.md`. Email-based endpoints (verification and password reset) are intentionally absent.

---

## Table of Contents

- [Conventions](#conventions)
- [Error Format](#error-format)
- [Endpoint Summary](#endpoint-summary)
- [Auth](#auth)
- [Lists](#lists)
- [Tasks](#tasks)
- [Account](#account)
- [Health](#health)

---

## Conventions

| Topic | Rule |
| --- | --- |
| Format | JSON in and out, UTF-8 |
| Field naming | `camelCase` |
| Timestamps | ISO 8601 in UTC, for example `2026-11-28T09:30:00.000Z` |
| Dates | `YYYY-MM-DD` (no time zone), used for `dueDate` |
| IDs | UUID v4 strings |
| Authentication | `Authorization: Bearer <accessToken>` on protected endpoints |
| Refresh token | HttpOnly cookie named `refresh_token`, scoped to `/v1/auth`. Never in a response body. |
| Request IDs | Every response includes `X-Request-Id`. The same ID appears in error bodies. |
| Body size | Maximum 100 KB |
| Empty responses | `204 No Content` has no body |
| Ownership | The user is always taken from the verified access token, never from the request body or query |
| Unowned resources | Another user's resource returns `404 NOT_FOUND`, never `403` |

**Content-Type:** requests with a body must send `Content-Type: application/json`. Otherwise the server returns `415 UNSUPPORTED_MEDIA_TYPE`.

---

## Error Format

Every error response uses this shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields are invalid.",
    "requestId": "req_01J9Z3K5Q2W8X7M4N6P1R0T3V5",
    "details": [
      { "field": "title", "issue": "Title is required." }
    ]
  }
}
```

`details` is present only for `VALIDATION_FAILED`. Other errors may omit it.

| HTTP status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Body, query, or path parameter fails validation |
| 400 | `INVALID_JSON` | Body is not valid JSON |
| 401 | `UNAUTHENTICATED` | Missing, invalid, or expired access token; invalid or revoked refresh token; wrong password on a protected action |
| 403 | `FORBIDDEN` | Action not allowed for this resource, such as renaming or deleting Inbox |
| 404 | `NOT_FOUND` | Resource does not exist or belongs to another user; unknown route |
| 409 | `CONFLICT` | Duplicate list name, duplicate email, or task `version` mismatch |
| 413 | `PAYLOAD_TOO_LARGE` | Body larger than 100 KB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Missing or wrong `Content-Type` |
| 429 | `RATE_LIMITED` | Too many requests; includes `Retry-After` header |
| 500 | `INTERNAL_ERROR` | Unexpected failure; details are logged, never returned |
| 503 | `SERVICE_UNAVAILABLE` | Readiness check failed |

**Login and registration** deliberately return generic messages to prevent account enumeration (see the Auth section).

---

## Endpoint Summary

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/v1/auth/register` | No | Create an account |
| POST | `/v1/auth/login` | No | Start a session |
| POST | `/v1/auth/refresh` | Refresh cookie | Rotate tokens and issue a new access token |
| POST | `/v1/auth/logout` | Refresh cookie (optional) | End the current session |
| GET | `/v1/auth/me` | Yes | Get the current user |
| GET | `/v1/lists` | Yes | List all lists with task counts |
| POST | `/v1/lists` | Yes | Create a list |
| PATCH | `/v1/lists/:listId` | Yes | Rename or reorder a list |
| DELETE | `/v1/lists/:listId` | Yes | Delete a list; its tasks move to Inbox |
| GET | `/v1/tasks` | Yes | Filter, search, sort, and paginate tasks |
| POST | `/v1/tasks` | Yes | Create a task |
| GET | `/v1/tasks/:taskId` | Yes | Get one task |
| PATCH | `/v1/tasks/:taskId` | Yes | Update a task |
| POST | `/v1/tasks/:taskId/complete` | Yes | Mark a task complete |
| POST | `/v1/tasks/:taskId/reopen` | Yes | Mark a task open |
| DELETE | `/v1/tasks/:taskId` | Yes | Delete a task |
| GET | `/v1/account/export` | Yes | Download all user data as JSON |
| DELETE | `/v1/account` | Yes | Schedule account deletion |
| GET | `/health/live` | No | Liveness check |
| GET | `/health/ready` | No | Readiness check (database) |

---

## Auth

Base path: `/v1/auth`

### Shared user object

```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "email": "ana@example.com",
  "displayName": "Ana",
  "createdAt": "2026-11-01T09:12:00.000Z",
  "deletionScheduledAt": null
}
```

`deletionScheduledAt` is non-null while an account is pending deletion.

---

### POST /v1/auth/register

Creates an account and its system Inbox list in one transaction. The account is active immediately (no email verification in v1.0).

**Auth:** none
**Rate limit:** 10 requests per hour per IP

**Request body**

```json
{
  "email": "ana@example.com",
  "password": "correct-horse-battery-9",
  "displayName": "Ana"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `email` | string | Yes | Valid email format; trimmed and lowercased; max 254 characters |
| `password` | string | Yes | 12 to 72 bytes; not on the common-password list |
| `displayName` | string | No | 1 to 100 characters; trimmed |

**Response: 201 Created**

```json
{
  "user": {
    "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "email": "ana@example.com",
    "displayName": "Ana",
    "createdAt": "2026-11-28T09:12:00.000Z",
    "deletionScheduledAt": null
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "expiresIn": 900
}
```

Registration also logs the user in: it sets the refresh cookie, so the client doesn't need a second request.

**Errors:** `400 VALIDATION_FAILED` (invalid email, weak or common password), `409 CONFLICT` (email already registered), `429 RATE_LIMITED`.

For `409`, the message is generic so it does not confirm that an email exists: "Unable to create account with these details." The client shows this message and suggests logging in.

---

### POST /v1/auth/login

Verifies credentials and starts a session.

**Auth:** none
**Rate limit:** 5 failed attempts per 15 minutes per account, plus a per-IP limit. Progressive delay after repeated failures.

**Request body**

```json
{
  "email": "ana@example.com",
  "password": "correct-horse-battery-9"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `email` | string | Yes | Valid email format |
| `password` | string | Yes | Non-empty, up to 72 bytes |

**Response: 200 OK**

Sets `Set-Cookie: refresh_token=<opaque>; HttpOnly; Secure; SameSite=Strict; Path=/v1/auth; Max-Age=2592000`

```json
{
  "user": {
    "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "email": "ana@example.com",
    "displayName": "Ana",
    "createdAt": "2026-11-01T09:12:00.000Z",
    "deletionScheduledAt": null
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "expiresIn": 900,
  "deletionCancelled": false
}
```

`deletionCancelled` is `true` when this login cancelled a pending account deletion. The client shows a notice in that case.

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED` with message "Invalid email or password." This is the same for an unknown email and a wrong password. Both paths run bcrypt so response timing is similar. `429 RATE_LIMITED` with `Retry-After`.

---

### POST /v1/auth/refresh

Issues a new access token and rotates the refresh token. The client calls this on app load and when an API call returns `401`.

**Auth:** refresh cookie
**Headers:** `Origin` must match the configured frontend origin

**Request body:** none

**Response: 200 OK**

Sets a new `refresh_token` cookie. The previous token is revoked.

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "expiresIn": 900
}
```

**Errors**

- `401 UNAUTHENTICATED`: cookie missing, expired, or revoked. If a revoked token is presented, the server also revokes every token in that family, and the client must log in again.
- `403 FORBIDDEN`: `Origin` header missing or not allowed.

---

### POST /v1/auth/logout

Revokes the current refresh token family and clears the cookie. Safe to call multiple times.

**Auth:** refresh cookie (optional; no cookie still returns 204)

**Request body:** none

**Response: 204 No Content**

Sets `Set-Cookie: refresh_token=; Max-Age=0; Path=/v1/auth; HttpOnly; Secure; SameSite=Strict`

**Errors:** `403 FORBIDDEN` if the `Origin` header is not allowed.

---

### GET /v1/auth/me

Returns the user for the current access token. Used on app start and to confirm a session.

**Auth:** Bearer access token

**Response: 200 OK**

```json
{
  "user": {
    "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "email": "ana@example.com",
    "displayName": "Ana",
    "createdAt": "2026-11-01T09:12:00.000Z",
    "deletionScheduledAt": null
  }
}
```

**Errors:** `401 UNAUTHENTICATED`.

---

## Lists

Base path: `/v1/lists`

### Shared list object

```json
{
  "id": "a1b2c3d4-0000-4000-8000-000000000001",
  "name": "Work",
  "isInbox": false,
  "position": 1,
  "openTaskCount": 12,
  "completedTaskCount": 4
}
```

---

### GET /v1/lists

Returns all lists for the user, including Inbox, ordered by `position` then `name`. Lists are not paginated: a user has a small number of them.

**Auth:** Bearer

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "a1b2c3d4-0000-4000-8000-000000000000",
      "name": "Inbox",
      "isInbox": true,
      "position": 0,
      "openTaskCount": 4,
      "completedTaskCount": 1
    },
    {
      "id": "a1b2c3d4-0000-4000-8000-000000000001",
      "name": "Work",
      "isInbox": false,
      "position": 1,
      "openTaskCount": 12,
      "completedTaskCount": 4
    }
  ]
}
```

**Errors:** `401 UNAUTHENTICATED`.

---

### POST /v1/lists

Creates a custom list. Names are unique per user, compared case-insensitively.

**Auth:** Bearer

**Request body**

```json
{
  "name": "Home"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | Yes | Trimmed; 1 to 100 characters; not blank |

**Response: 201 Created**

```json
{
  "id": "e5f6a7b8-0000-4000-8000-000000000002",
  "name": "Home",
  "isInbox": false,
  "position": 2,
  "openTaskCount": 0,
  "completedTaskCount": 0
}
```

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `409 CONFLICT` with message "A list with this name already exists."

---

### PATCH /v1/lists/:listId

Renames a list, changes its position, or both. At least one field is required.

**Auth:** Bearer

**Path parameters:** `listId` (UUID)

**Request body**

```json
{
  "name": "Home and Family",
  "position": 3
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | No | Same rules as create |
| `position` | integer | No | 0 or greater |

**Response: 200 OK**

```json
{
  "id": "e5f6a7b8-0000-4000-8000-000000000002",
  "name": "Home and Family",
  "isInbox": false,
  "position": 3,
  "openTaskCount": 0,
  "completedTaskCount": 0
}
```

**Errors**

- `400 VALIDATION_FAILED`: no fields sent, or invalid values
- `401 UNAUTHENTICATED`
- `403 FORBIDDEN`: list is Inbox (name and position of Inbox can't be changed; `isInbox` lists are protected)
- `404 NOT_FOUND`: list does not exist or belongs to another user
- `409 CONFLICT`: duplicate name

---

### DELETE /v1/lists/:listId

Deletes a list. Its tasks move to Inbox first. Both happen in one transaction.

**Auth:** Bearer

**Path parameters:** `listId` (UUID)

**Response: 200 OK**

```json
{
  "deleted": true,
  "movedTaskCount": 3
}
```

**Errors:** `401 UNAUTHENTICATED`, `403 FORBIDDEN` (Inbox cannot be deleted), `404 NOT_FOUND`.

---

## Tasks

Base path: `/v1/tasks`

### Shared task object

```json
{
  "id": "t1000000-0000-4000-8000-000000000001",
  "listId": "c3d4e5f6-0000-4000-8000-000000000001",
  "title": "Submit quarterly report",
  "notes": "Include the churn chart",
  "priority": 2,
  "dueDate": "2026-12-01",
  "completedAt": null,
  "createdAt": "2026-11-20T10:00:00.000Z",
  "updatedAt": "2026-11-25T08:30:00.000Z",
  "version": 3
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string (UUID) | |
| `listId` | string (UUID) | List the task belongs to |
| `title` | string | 1 to 255 characters |
| `notes` | string or null | Up to 5000 characters |
| `priority` | integer | 0 = low, 1 = medium, 2 = high |
| `dueDate` | string or null | `YYYY-MM-DD` |
| `completedAt` | string or null | ISO timestamp when completed; null when open |
| `createdAt` | string | ISO timestamp |
| `updatedAt` | string | ISO timestamp |
| `version` | integer | Starts at 1; increments on every change |

---

### GET /v1/tasks

Returns tasks matching the filters. Results are cursor-paginated.

**Auth:** Bearer

**Query parameters**

| Parameter | Type | Default | Rules |
| --- | --- | --- | --- |
| `listId` | UUID | none | Limit to one list; must belong to the user |
| `status` | enum | `open` | `open`, `completed`, or `all` |
| `due` | enum | none | `today`, `overdue`, `upcoming`, or `none`. `today` means due today or earlier and open. Requires `date` for `today`, `overdue`, and `upcoming`. |
| `date` | string | none | `YYYY-MM-DD`, the user's local date. Required when `due` is `today`, `overdue`, or `upcoming`. |
| `q` | string | none | Title search, 1 to 100 characters |
| `sort` | enum | `dueDate` | `dueDate`, `priority`, or `createdAt` |
| `order` | enum | `asc` | `asc` or `desc` |
| `limit` | integer | 50 | 1 to 100 |
| `cursor` | string | none | Opaque value from a previous `page.nextCursor` |

Example: `GET /v1/tasks?listId=c3d4e5f6-0000-4000-8000-000000000001&status=open&sort=dueDate&limit=2`

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "t1000000-0000-4000-8000-000000000001",
      "listId": "c3d4e5f6-0000-4000-8000-000000000001",
      "title": "Submit quarterly report",
      "notes": "Include the churn chart",
      "priority": 2,
      "dueDate": "2026-12-01",
      "completedAt": null,
      "createdAt": "2026-11-20T10:00:00.000Z",
      "updatedAt": "2026-11-25T08:30:00.000Z",
      "version": 3
    }
  ],
  "page": {
    "limit": 2,
    "hasMore": true,
    "nextCursor": "eyJkdWUiOiIyMDI2LTEyLTAxIiwiaWQiOiJ0MTAwMDAwMC0wMDAwIn0"
  }
}
```

`nextCursor` is `null` when `hasMore` is `false`. Cursors are opaque; clients must not parse them.

**Errors:** `400 VALIDATION_FAILED` (invalid enum, date format, or missing `date` for a `due` filter; invalid or tampered cursor), `401 UNAUTHENTICATED`, `404 NOT_FOUND` (`listId` not owned by the user).

---

### POST /v1/tasks

Creates a task. If `listId` is omitted, the task goes to Inbox.

**Auth:** Bearer
**Headers (optional):** `Idempotency-Key: <string up to 255 characters>`

**Request body**

```json
{
  "title": "Buy groceries",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueDate": "2026-11-28",
  "listId": "a1b2c3d4-0000-4000-8000-000000000000"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | Yes | Trimmed; 1 to 255 characters |
| `notes` | string | No | Up to 5000 characters; `null` allowed |
| `priority` | integer | No | 0, 1, or 2; default 1 |
| `dueDate` | string | No | `YYYY-MM-DD`; `null` allowed |
| `listId` | UUID | No | Must belong to the user; default Inbox |

**Response: 201 Created**

```json
{
  "id": "t9000000-0000-4000-8000-000000000009",
  "listId": "a1b2c3d4-0000-4000-8000-000000000000",
  "title": "Buy groceries",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueDate": "2026-11-28",
  "completedAt": null,
  "createdAt": "2026-11-28T12:00:00.000Z",
  "updatedAt": "2026-11-28T12:00:00.000Z",
  "version": 1
}
```

**Idempotency:** if the same `Idempotency-Key` is sent again by the same user within 24 hours, the server returns the original `201` response (same body) and creates nothing new. The same key with a different request body returns `409 CONFLICT`.

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `404 NOT_FOUND` (`listId` not owned by the user), `409 CONFLICT` (idempotency key reused with a different body).

---

### GET /v1/tasks/:taskId

Returns one task.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Response: 200 OK**

Returns the shared task object.

**Errors:** `400 VALIDATION_FAILED` (not a UUID), `401 UNAUTHENTICATED`, `404 NOT_FOUND`.

---

### PATCH /v1/tasks/:taskId

Partially updates a task. Only sent fields change. Send `null` to clear `notes` or `dueDate`.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Request body**

```json
{
  "title": "Buy groceries and snacks",
  "dueDate": null,
  "listId": "c3d4e5f6-0000-4000-8000-000000000001",
  "version": 1
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | No | Same rules as create |
| `notes` | string or null | No | Up to 5000 characters |
| `priority` | integer | No | 0, 1, or 2 |
| `dueDate` | string or null | No | `YYYY-MM-DD` or `null` to clear |
| `listId` | UUID | No | Must belong to the user |
| `version` | integer | No | If sent, must match the current version |

At least one field besides `version` is required. Changing `title` or `notes` does not change completion state. Completion is changed only by the complete and reopen endpoints.

**Response: 200 OK**

Returns the updated task with `version` incremented by 1.

```json
{
  "id": "t9000000-0000-4000-8000-000000000009",
  "listId": "c3d4e5f6-0000-4000-8000-000000000001",
  "title": "Buy groceries and snacks",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueDate": null,
  "completedAt": null,
  "createdAt": "2026-11-28T12:00:00.000Z",
  "updatedAt": "2026-11-28T12:15:00.000Z",
  "version": 2
}
```

**Errors**

- `400 VALIDATION_FAILED`: no changes sent, or invalid values
- `401 UNAUTHENTICATED`
- `404 NOT_FOUND`: task or target list not found for this user
- `409 CONFLICT`: `version` does not match. Message: "This task was changed elsewhere. Reload and try again."

---

### POST /v1/tasks/:taskId/complete

Marks the task complete. Sets `completedAt` to the server time. Idempotent: completing an already completed task returns the existing state.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Request body:** none

**Response: 200 OK**

Returns the task. `completedAt` is set and `version` is incremented on the first call only.

```json
{
  "id": "t9000000-0000-4000-8000-000000000009",
  "listId": "c3d4e5f6-0000-4000-8000-000000000001",
  "title": "Buy groceries and snacks",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueDate": null,
  "completedAt": "2026-11-28T12:30:00.000Z",
  "createdAt": "2026-11-28T12:00:00.000Z",
  "updatedAt": "2026-11-28T12:30:00.000Z",
  "version": 3
}
```

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`.

---

### POST /v1/tasks/:taskId/reopen

Marks the task open again and clears `completedAt`. Idempotent: reopening an open task returns the existing state.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Request body:** none

**Response: 200 OK**

Returns the task with `completedAt: null`.

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`.

---

### DELETE /v1/tasks/:taskId

Permanently deletes a task. There is no trash in v1.0.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Response: 204 No Content**

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`.

---

## Account

Base path: `/v1/account`

### GET /v1/account/export

Downloads all of the user's data as a JSON file. Used for backup and for leaving the service.

**Auth:** Bearer
**Rate limit:** 5 requests per hour per user

**Response: 200 OK**

Headers:
- `Content-Type: application/json`
- `Content-Disposition: attachment; filename="todo-export-2026-11-28.json"`

Body:

```json
{
  "exportedAt": "2026-11-28T12:45:00.000Z",
  "user": {
    "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "email": "ana@example.com",
    "displayName": "Ana",
    "createdAt": "2026-11-01T09:12:00.000Z"
  },
  "lists": [
    {
      "id": "a1b2c3d4-0000-4000-8000-000000000000",
      "name": "Inbox",
      "isInbox": true,
      "position": 0,
      "createdAt": "2026-11-01T09:12:00.000Z"
    }
  ],
  "tasks": [
    {
      "id": "t9000000-0000-4000-8000-000000000009",
      "listId": "a1b2c3d4-0000-4000-8000-000000000000",
      "title": "Buy groceries",
      "notes": "Milk, eggs, bread",
      "priority": 1,
      "dueDate": "2026-11-28",
      "completedAt": null,
      "createdAt": "2026-11-28T12:00:00.000Z",
      "updatedAt": "2026-11-28T12:00:00.000Z"
    }
  ]
}
```

The export never includes the password hash, refresh token data, IP addresses, or user agents.

**Errors:** `401 UNAUTHENTICATED`, `429 RATE_LIMITED`.

---

### DELETE /v1/account

Schedules permanent deletion of the account in 14 days. Revokes all sessions immediately. Logging in before the deadline cancels the deletion.

**Auth:** Bearer

**Request body**

```json
{
  "password": "correct-horse-battery-9",
  "confirmation": "DELETE"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `password` | string | Yes | Must match the current password |
| `confirmation` | string | Yes | Exactly `DELETE` |

**Response: 202 Accepted**

```json
{
  "scheduledDeletionAt": "2026-12-12T12:45:00.000Z",
  "message": "Your account will be permanently deleted on the date shown. Log in before then to cancel."
}
```

Repeating the request while deletion is already scheduled returns `202` with the original `scheduledDeletionAt`. The date does not move.

**Errors**

- `400 VALIDATION_FAILED`: `confirmation` is not `DELETE`
- `401 UNAUTHENTICATED`: wrong password, or token invalid. The message for a wrong password is "Password is incorrect."

---

## Health

Health endpoints are at the root, outside `/v1`. They don't require authentication and aren't rate limited.

### GET /health/live

Checks that the process is running. Does not touch the database.

**Response: 200 OK**

```json
{
  "status": "ok"
}
```

---

### GET /health/ready

Checks that the database is reachable by running `select 1` through the pool.

**Response: 200 OK**

```json
{
  "status": "ok",
  "database": "ok"
}
```

**Response: 503 Service Unavailable**

```json
{
  "status": "unavailable",
  "database": "unreachable"
}
```

The response never includes connection details or error messages.

---

## Notes for Implementers

- **Validation source of truth:** each request and response shape maps to a Zod schema in `packages/shared`. This document and those schemas must change together.
- **Versioning:** breaking changes move to `/v2`. Additive changes (new optional fields) are allowed within `/v1`. Clients must ignore unknown response fields.
- **Pending decisions** from `TECH_STACK.md` affect this contract: the rate-limit store (in-memory for one instance) and the Express 5 choice do not change request or response shapes.