# Frontend Contract Alignment Audit

Generated: 2026-11-30

This audit maps every backend endpoint (from `backend_api_contract.md`) to the current frontend implementation status.

## Status Legend

- **MISSING** - No implementation exists
- **PARTIAL** - Some code exists but incomplete or incorrect
- **ALIGNED** - Fully implemented and matches contract
- **N/A** - Not applicable (backend-only endpoint)

---

## Auth Endpoints

| Endpoint | Contract Spec | Frontend Status | Gap Description |
|----------|---------------|-----------------|-----------------|
| POST /v1/auth/register | Returns `{user, accessToken, expiresIn}`, sets refresh cookie | **MISSING** | No register form, no API call, no token storage |
| POST /v1/auth/login | Returns `{user, accessToken, expiresIn, deletionCancelled}`, sets refresh cookie | **MISSING** | No login form, no API call, no token storage |
| POST /v1/auth/refresh | Returns `{accessToken, expiresIn}`, rotates refresh cookie | **MISSING** | No refresh logic, no proactive refresh timer, no 401 retry |
| POST /v1/auth/logout | Returns 204, clears refresh cookie | **MISSING** | No logout function, no cache clear, no cross-tab broadcast |
| GET /v1/auth/me | Returns `{user}` | **MISSING** | No getMe query, no auth state management |

---

## Lists Endpoints

| Endpoint | Contract Spec | Frontend Status | Gap Description |
|----------|---------------|-----------------|-----------------|
| GET /v1/lists | Returns `{data: List[]}` with task counts | **MISSING** | No fetchLists, no query key, no sidebar |
| POST /v1/lists | Body: `{name}`, returns `List` | **MISSING** | No createList, no form, no invalidation |
| PATCH /v1/lists/:listId | Body: `{name?, position?}`, returns `List` | **MISSING** | No updateList, no rename/reorder UI |
| DELETE /v1/lists/:listId | Returns `{deleted, movedTaskCount}` | **MISSING** | No deleteList, no confirmation dialog |

---

## Tasks Endpoints

| Endpoint | Contract Spec | Frontend Status | Gap Description |
|----------|---------------|-----------------|-----------------|
| GET /v1/tasks | Cursor pagination, filters, returns `{data, page}` | **MISSING** | No fetchTasks, no infinite query, no filter UI |
| POST /v1/tasks | Body: task fields, optional Idempotency-Key header, returns `Task` | **MISSING** | No createTask, no form, no idempotency key generation |
| GET /v1/tasks/:taskId | Returns `Task` | **MISSING** | No fetchTask, no detail view |
| PATCH /v1/tasks/:taskId | Body: partial task + version, returns updated `Task` | **MISSING** | No updateTask, no edit form, no version handling |
| POST /v1/tasks/:taskId/complete | Returns `Task` (idempotent) | **MISSING** | No completeTask, no optimistic update |
| POST /v1/tasks/:taskId/reopen | Returns `Task` (idempotent) | **MISSING** | No reopenTask, no optimistic update |
| DELETE /v1/tasks/:taskId | Returns 204 | **MISSING** | No deleteTask, no optimistic delete |

---

## Account Endpoints

| Endpoint | Contract Spec | Frontend Status | Gap Description |
|----------|---------------|-----------------|-----------------|
| GET /v1/account/export | Returns Blob (JSON file download) | **MISSING** | No exportAccount, no blob handling |
| DELETE /v1/account | Body: `{password, confirmation}`, returns `{scheduledDeletionAt, message}` | **MISSING** | No deleteAccount, no confirmation form |

---

## Health Endpoints

| Endpoint | Contract Spec | Frontend Status | Gap Description |
|----------|---------------|-----------------|-----------------|
| GET /health/live | Returns `{status: "ok"}` | **N/A** | Backend-only monitoring |
| GET /health/ready | Returns `{status, database}` | **N/A** | Backend-only monitoring |

---

## Cross-Cutting Concerns

| Concern | Contract Spec | Frontend Status | Gap Description |
|---------|---------------|-----------------|-----------------|
| API Client (`apiRequest`) | Base URL, credentials, auth header, 401 retry, error mapping | **MISSING** | No api-client.js at all |
| Query Keys | Centralized in `lib/query-keys.js` | **MISSING** | No query-keys.js |
| Token Handling | Access token in memory, proactive refresh, cross-tab logout | **MISSING** | No token storage, no refresh scheduling |
| Error Handling | `ApiError` class, code-to-UI mapping, Sentry integration | **MISSING** | No error classes, no toast system |
| Validation Schemas | Zod schemas in `packages/shared` | **MISSING** | No shared schemas, no form validation |
| Router/Pages | Routes per Page-to-Endpoint Map | **MISSING** | No React Router, no pages |
| Accessibility | ARIA labels, focus management, reduced motion | **MISSING** | No a11y implementation |
| Performance | Code splitting, memoization, virtualization | **MISSING** | No perf optimizations |

---

## Summary

| Category | Total Endpoints | Missing | Partial | Aligned |
|----------|-----------------|---------|---------|---------|
| Auth | 5 | 5 | 0 | 0 |
| Lists | 4 | 4 | 0 | 0 |
| Tasks | 8 | 8 | 0 | 0 |
| Account | 2 | 2 | 0 | 0 |
| Health | 2 | N/A | N/A | N/A |
| Cross-Cutting | 8 | 8 | 0 | 0 |
| **TOTAL** | **29** | **27** | **0** | **0** |

**Overall: 0% aligned** - The frontend is a blank React 19 + Vite scaffold with zero API integration.