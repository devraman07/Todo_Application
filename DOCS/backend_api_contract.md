# API Contract: Personal Todo App (v1.0)

**Revised:** 2026-12-11 (summary endpoint removed; due, upcoming and completed endpoints added; `dueDate` replaced by `dueAt`)

Base URL: `https://api.<your-domain>/v1` (operational endpoints live at the root, without `/v1`)

This document defines every v1.0 endpoint: its purpose, request and response bodies, status codes, and errors. It is meant to stay in step with `FEATURES.md`, `TECH_STACK.md`, and `database.md`. Where they differ, this document is the source of truth for the API. Email-based endpoints (verification and password reset) are intentionally absent.

---

## Changes in This Revision

The app has not been released, so these changes are made inside `/v1`.

- **Removed** `GET /v1/tasks/summary`. The sidebar no longer shows category counts.
- **Added** `GET /v1/tasks/due`, `GET /v1/tasks/upcoming`, and `GET /v1/tasks/completed`.
- **Replaced** the `dueDate` field (a date) with `dueAt` (a UTC timestamp). "Due" and "upcoming" are computed from the server clock, so clients no longer send their local date.
- **Removed** the `due` and `date` query parameters from `GET /v1/tasks`.
- **Added** `page.total` to every list response.
- **Changed** the `status` default on `GET /v1/tasks` from `open` to `all`.
- **Renamed** `sort=dueDate` to `sort=dueAt`. Tasks with no `dueAt` sort last in both directions.
- **Clarified** what `deletionScheduledAt` means, how idempotency keys are stored, and how the `Origin` header is matched.

---

## Table of Contents

- [Conventions](#conventions)
- [Error Format](#error-format)
- [Endpoint Summary](#endpoint-summary)
- [Auth](#auth)
- [Tasks](#tasks)
- [Account](#account)
- [Health](#health)
- [Notes for Implementers](#notes-for-implementers)

---

## Conventions

| Topic | Rule |
| --- | --- |
| Format | JSON in and out, UTF-8 |
| Field naming | `camelCase` |
| Timestamps | ISO 8601 in UTC with milliseconds, for example `2026-11-28T09:30:00.000Z`. Used for every date and time field, including `dueAt`. |
| Server clock | "Due" and "upcoming" are computed from the server's UTC clock at request time. Clients never send their local date. |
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

`details` is present only for `VALIDATION_FAILED`. Other errors omit it.

| HTTP status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Body, query, or path parameter fails validation, including an invalid or mismatched cursor |
| 400 | `INVALID_JSON` | Body is not valid JSON |
| 401 | `UNAUTHENTICATED` | Missing, invalid, or expired access token; invalid or revoked refresh token; wrong password on a protected action |
| 403 | `FORBIDDEN` | Action not allowed for this resource, or `Origin` header not allowed |
| 404 | `NOT_FOUND` | Resource does not exist or belongs to another user; unknown route |
| 409 | `CONFLICT` | Duplicate email, task `version` mismatch, or idempotency key reused with a different body |
| 413 | `PAYLOAD_TOO_LARGE` | Body larger than 100 KB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Missing or wrong `Content-Type` |
| 429 | `RATE_LIMITED` | Too many requests; includes `Retry-After` header |
| 500 | `INTERNAL_ERROR` | Unexpected failure; details are logged, never returned. No stack traces or internal messages in the response. |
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
| GET | `/v1/tasks` | Yes | List all tasks with filters, search, sort, and pagination |
| GET | `/v1/tasks/due` | Yes | Open tasks whose due time has passed |
| GET | `/v1/tasks/upcoming` | Yes | Open tasks due within the next few hours |
| GET | `/v1/tasks/completed` | Yes | Completed tasks, newest first |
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

`deletionScheduledAt` is the UTC time when the account will be permanently deleted (the deletion request time plus 14 days). It is `null` when no deletion is pending.

---

### POST /v1/auth/register

Creates an account. The account is active immediately (no email verification in v1.0).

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
**Headers:** `Origin` must exactly match (scheme, host, and port) one of the frontend origins configured for the environment.

**Request body:** none

**Response: 200 OK**

Sets a new `refresh_token` cookie. The previous token is revoked. Revoking the old token and storing the new one happen in a single database transaction.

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
**Headers:** `Origin` must be an allowed frontend origin, as for refresh.

**Request body:** none

**Response: 204 No Content**

Sets `Set-Cookie: refresh_token=; Max-Age=0; Path=/v1/auth; HttpOnly; Secure; SameSite=Strict`

**Errors:** `403 FORBIDDEN` if the `Origin` header is missing or not allowed.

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

## Tasks

Base path: `/v1/tasks`

### Shared task object

```json
{
  "id": "t1000000-0000-4000-8000-000000000001",
  "category": "work",
  "title": "Submit quarterly report",
  "notes": "Include the churn chart",
  "priority": 2,
  "dueAt": "2026-12-01T17:00:00.000Z",
  "completedAt": null,
  "createdAt": "2026-11-20T10:00:00.000Z",
  "updatedAt": "2026-11-25T08:30:00.000Z",
  "version": 3
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string (UUID) | |
| `category` | enum | One of `work`, `personal`, `shopping`, `health`, `errands`, or `other`. Always set on every task. |
| `title` | string | 1 to 255 characters |
| `notes` | string or null | Up to 5000 characters |
| `priority` | integer | 0 = low, 1 = medium, 2 = high |
| `dueAt` | string or null | When the task is due, as a UTC timestamp. `null` when the task has no due time. |
| `completedAt` | string or null | ISO timestamp when completed; null when open |
| `createdAt` | string | ISO timestamp |
| `updatedAt` | string | ISO timestamp |
| `version` | integer | Starts at 1; increments on every change |

**Writing `dueAt`:** requests accept any ISO 8601 date-time that includes `Z` or a UTC offset, for example `2026-12-01T17:00:00.000Z` or `2026-12-01T22:30:00+05:30`. The server stores UTC and always returns UTC with milliseconds. A date with no time (`2026-12-01`) is rejected with `400 VALIDATION_FAILED`. A time in the past is allowed.

---

### Shared list behavior

Four endpoints return lists of tasks: `GET /v1/tasks`, `GET /v1/tasks/due`, `GET /v1/tasks/upcoming`, and `GET /v1/tasks/completed`. They share the response shape and rules below.

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "t1000000-0000-4000-8000-000000000001",
      "category": "work",
      "title": "Submit quarterly report",
      "notes": "Include the churn chart",
      "priority": 2,
      "dueAt": "2026-12-01T17:00:00.000Z",
      "completedAt": null,
      "createdAt": "2026-11-20T10:00:00.000Z",
      "updatedAt": "2026-11-25T08:30:00.000Z",
      "version": 3
    }
  ],
  "page": {
    "limit": 2,
    "total": 7,
    "hasMore": true,
    "nextCursor": "eyJkdWUiOiIyMDI2LTEyLTAxIiwiaWQiOiJ0MTAwMDAwMC0wMDAwIn0"
  }
}
```

| Field | Notes |
| --- | --- |
| `data` | The tasks on this page, in the endpoint's sort order |
| `page.limit` | The limit that was applied |
| `page.total` | How many tasks match the filters across all pages. It ignores `limit` and `cursor`. |
| `page.hasMore` | `true` when another page exists |
| `page.nextCursor` | Opaque value for the next page; `null` when `hasMore` is `false` |

**Query parameters on all four endpoints**

| Parameter | Type | Default | Rules |
| --- | --- | --- | --- |
| `category` | enum | none | `work`, `personal`, `shopping`, `health`, `errands`, or `other` |
| `limit` | integer | 50 | 1 to 100 |
| `cursor` | string | none | Opaque value from a previous `page.nextCursor` |

**Cursor rules**

- Cursors are opaque. Clients must not parse them.
- A cursor works only with the endpoint and sort that produced it. A cursor that is invalid, tampered with, or from a different endpoint or sort returns `400 VALIDATION_FAILED`.
- Clients must drop the cursor whenever a filter, `sort`, or `order` changes.
- When two tasks have the same sort value, `id` breaks the tie, in the same direction as the sort.

**Typical dashboard use:** call each list endpoint with `limit=5` and show `page.total` as the count and `data` as the preview.

---

### GET /v1/tasks

Returns every task for the user, open and completed, unless filtered. This is the "All" view.

**Auth:** Bearer

**Query parameters** (in addition to `category`, `limit`, and `cursor` above)

| Parameter | Type | Default | Rules |
| --- | --- | --- | --- |
| `status` | enum | `all` | `all`, `open`, or `completed` |
| `q` | string | none | Title search, 1 to 100 characters |
| `sort` | enum | `dueAt` | `dueAt`, `priority`, or `createdAt` |
| `order` | enum | `asc` | `asc` or `desc` |

When sorting by `dueAt`, tasks with no `dueAt` always come last, in both directions.

Example: `GET /v1/tasks?category=work&status=open&sort=dueAt&limit=2`

**Response: 200 OK**

Returns the list response shown under [Shared list behavior](#shared-list-behavior).

**Errors:** `400 VALIDATION_FAILED` (invalid enum, invalid or mismatched cursor), `401 UNAUTHENTICATED`.

---

### GET /v1/tasks/due

Returns open tasks whose due time has passed: `completedAt` is `null` and `dueAt` is earlier than the server's current time. Tasks with no `dueAt` are never included.

**Auth:** Bearer

**Query parameters:** `category`, `limit`, `cursor`

**Sort:** `dueAt` ascending (most overdue first), then `id`. Not configurable.

Example: `GET /v1/tasks/due?limit=5`

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "t2000000-0000-4000-8000-000000000002",
      "category": "personal",
      "title": "Renew library card",
      "notes": null,
      "priority": 1,
      "dueAt": "2026-11-27T17:00:00.000Z",
      "completedAt": null,
      "createdAt": "2026-11-20T10:00:00.000Z",
      "updatedAt": "2026-11-20T10:00:00.000Z",
      "version": 1
    }
  ],
  "page": {
    "limit": 5,
    "total": 1,
    "hasMore": false,
    "nextCursor": null
  }
}
```

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`.

---

### GET /v1/tasks/upcoming

Returns open tasks that are due soon: `completedAt` is `null` and `dueAt` is between the server's current time and the current time plus the window. A task due exactly now counts as upcoming, not due. Once its `dueAt` passes, it moves to the due list.

Tasks that are due later than the window, and tasks with no `dueAt`, are not included. They appear only in `GET /v1/tasks`.

**Auth:** Bearer

**Query parameters:** `category`, `limit`, `cursor`, and:

| Parameter | Type | Default | Rules |
| --- | --- | --- | --- |
| `hours` | integer | 24 | 1 to 168. The size of the window in hours. |

**Sort:** `dueAt` ascending (soonest first), then `id`. Not configurable.

Example: `GET /v1/tasks/upcoming?hours=6&limit=5`

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "t3000000-0000-4000-8000-000000000003",
      "category": "work",
      "title": "Send invoice",
      "notes": "Client A, November hours",
      "priority": 2,
      "dueAt": "2026-11-28T15:00:00.000Z",
      "completedAt": null,
      "createdAt": "2026-11-25T09:00:00.000Z",
      "updatedAt": "2026-11-25T09:00:00.000Z",
      "version": 1
    }
  ],
  "page": {
    "limit": 5,
    "total": 1,
    "hasMore": false,
    "nextCursor": null
  }
}
```

**Errors:** `400 VALIDATION_FAILED` (for example `hours` outside 1 to 168), `401 UNAUTHENTICATED`.

---

### GET /v1/tasks/completed

Returns tasks that have been marked complete: `completedAt` is not `null`. The task's `dueAt` does not matter. Reopening a task removes it from this list.

**Auth:** Bearer

**Query parameters:** `category`, `limit`, `cursor`

**Sort:** `completedAt` descending (most recently completed first), then `id` descending. Not configurable.

Example: `GET /v1/tasks/completed?limit=5`

**Response: 200 OK**

```json
{
  "data": [
    {
      "id": "t4000000-0000-4000-8000-000000000004",
      "category": "shopping",
      "title": "Buy printer paper",
      "notes": null,
      "priority": 0,
      "dueAt": null,
      "completedAt": "2026-11-28T10:15:00.000Z",
      "createdAt": "2026-11-26T08:00:00.000Z",
      "updatedAt": "2026-11-28T10:15:00.000Z",
      "version": 2
    }
  ],
  "page": {
    "limit": 5,
    "total": 1,
    "hasMore": false,
    "nextCursor": null
  }
}
```

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`.

---

### POST /v1/tasks

Creates a task. If `category` is omitted, the task is `other`.

**Auth:** Bearer
**Headers (optional):** `Idempotency-Key: <string up to 255 characters>`

**Request body**

```json
{
  "title": "Buy groceries",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueAt": "2026-11-28T17:00:00.000Z",
  "category": "work"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | Yes | Trimmed; 1 to 255 characters |
| `notes` | string | No | Up to 5000 characters; `null` allowed |
| `priority` | integer | No | 0, 1, or 2; default 1 |
| `dueAt` | string | No | ISO 8601 date-time with `Z` or a UTC offset; `null` allowed; see [Writing `dueAt`](#shared-task-object) |
| `category` | enum | No | `work`, `personal`, `shopping`, `health`, `errands`, or `other`; default `other` |

**Response: 201 Created**

```json
{
  "id": "t9000000-0000-4000-8000-000000000009",
  "category": "work",
  "title": "Buy groceries",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueAt": "2026-11-28T17:00:00.000Z",
  "completedAt": null,
  "createdAt": "2026-11-28T12:00:00.000Z",
  "updatedAt": "2026-11-28T12:00:00.000Z",
  "version": 1
}
```

**Idempotency:** if the same `Idempotency-Key` is sent again by the same user within 24 hours, the server returns the original `201` response (same body) and creates nothing new. The same key with a different request body returns `409 CONFLICT`. To do this, the server stores the key, a hash of the request body, and the original response for each user for 24 hours.

**Errors:** `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `409 CONFLICT` (idempotency key reused with a different body).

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

Partially updates a task. Only sent fields change. Send `null` to clear `notes` or `dueAt`.

**Auth:** Bearer

**Path parameters:** `taskId` (UUID)

**Request body**

```json
{
  "title": "Buy groceries and snacks",
  "dueAt": null,
  "category": "work",
  "version": 1
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | No | Same rules as create |
| `notes` | string or null | No | Up to 5000 characters |
| `priority` | integer | No | 0, 1, or 2 |
| `dueAt` | string or null | No | ISO 8601 date-time with `Z` or a UTC offset, or `null` to clear |
| `category` | enum | No | One of the category values |
| `version` | integer | No | If sent, must match the current version |

At least one field besides `version` is required. Changing `title` or `notes` does not change completion state. Completion is changed only by the complete and reopen endpoints.

**Response: 200 OK**

Returns the updated task with `version` incremented by 1.

```json
{
  "id": "t9000000-0000-4000-8000-000000000009",
  "category": "work",
  "title": "Buy groceries and snacks",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueAt": null,
  "completedAt": null,
  "createdAt": "2026-11-28T12:00:00.000Z",
  "updatedAt": "2026-11-28T12:15:00.000Z",
  "version": 2
}
```

**Errors**

- `400 VALIDATION_FAILED`: no changes sent, or invalid values
- `401 UNAUTHENTICATED`
- `404 NOT_FOUND`: task not found for this user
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
  "category": "work",
  "title": "Buy groceries and snacks",
  "notes": "Milk, eggs, bread",
  "priority": 1,
  "dueAt": null,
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

Returns the task with `completedAt: null`. `version` is incremented on the first call only.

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
  "tasks": [
    {
      "id": "t9000000-0000-4000-8000-000000000009",
      "category": "work",
      "title": "Buy groceries",
      "notes": "Milk, eggs, bread",
      "priority": 1,
      "dueAt": "2026-11-28T17:00:00.000Z",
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

`scheduledDeletionAt` is the same value that `deletionScheduledAt` shows on the user object: the request time plus 14 days. Repeating the request while deletion is already scheduled returns `202` with the original `scheduledDeletionAt`. The date does not move.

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

The response never includes connection details or error messages. These exact JSON shapes are part of the contract.

---

## Notes for Implementers

- **Validation source of truth:** each request and response shape maps to a Zod schema in `packages/shared`. This document and those schemas must change together.
- **Versioning:** breaking changes move to `/v2`. Additive changes (new optional fields) are allowed within `/v1`. Clients must ignore unknown response fields. The changes in this revision were made before the first release, so they did not need a new version.
- **Route order:** register `/tasks/due`, `/tasks/upcoming`, and `/tasks/completed` before `/tasks/:taskId`. Otherwise Express reads the word as a task ID and returns `400 VALIDATION_FAILED`.
- **Server clock:** "due" means `dueAt < now` and "upcoming" means `now <= dueAt <= now + hours`, where `now` is read once per request. Never use a client-supplied date for these.
- **Counts:** `page.total` comes from a count query using the same filters as the list query, without `limit` or `cursor`.
- **Database changes this revision needs** (to be recorded in `database.md`): replace `due_date date` with `due_at timestamptz`, rebuild `idx_tasks_open_due` on `(user_id, due_at) WHERE completed_at IS NULL`, and keep `idx_tasks_user_completed` for the completed endpoint.
- **Account deletion storage:** `deletionScheduledAt` and `scheduledDeletionAt` are the time of permanent deletion (request time plus 14 days). The database column that backs them must hold that value, or the API must derive it, so that both agree.
- **Pending decisions** from `TECH_STACK.md` affect this contract: the rate-limit store (in-memory for one instance) and the Express 5 choice do not change request or response shapes.