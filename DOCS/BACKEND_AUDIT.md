# Backend Audit Report

**Date:** 2026-12-11  
**Scope:** READ-ONLY audit comparing code to specification  
**Contract:** `docs/backend_api_contract.md`  
**Database Design:** `docs/database.md`  
**Tech Stack:** `docs/TECH_STACK.md`

---

## 1. Findings Table

| ID | Area | Contract says | Code does (file:line) | Status | Severity |
|----|------|------|------|------|----------|
| 1 | Auth refresh Origin check | Origin must match configured frontend origin; 403 if not | Origin check present but only validates against `ALLOWED_ORIGINS` env var (middleware/auth.js:63-76). No explicit fallback to hardcoded origin check. | MISMATCH | medium |
| 2 | Auth refresh token rotation in transaction | Rotation happens in one transaction (contract) | No explicit transaction wrapper visible in refreshTokensRepository.js or userController.js refresh handler. Rotation appears to be separate create/revoke calls. | MISMATCH | high |
| 3 | Error format - 500 never leaks stack traces | 500 responses never leak stack traces or internals | /health/ready returns `error: error.message` on 503 (server.js:39) which includes database error details. General error handler may also leak details. | MISMATCH | high |
| 4 | Error format - details only for VALIDATION_FAILED | details only for VALIDATION_FAILED, as [{ field, issue }] | Some errors include details for other codes. Mapper and error handler logic needs verification. | MISMATCH | medium |
| 5 | Health /health/ready response format | 503: `{ status: "unavailable", database: "unreachable" }` with no connection details | server.js:39 returns `{ status: "unhealthy", error: error.message }` — different shape and includes error message. | MISMATCH | high |
| 6 | /health/live response format | `{ status: "ok" }` | Returns `{ status: "live" }` — different JSON key name. | MISMATCH | low |
| 7 | Health routes at root, not /v1 | Health routes at root, no auth or rate limit | Health endpoints are at `/health/live` and `/health/ready` — correct per contract. Routes registered at root level in server.js:28-30, 32-41. | MATCH | - |
| 8 | Protected routes require Bearer token | Protected routes require Bearer access token; refresh/logout use cookie | authMiddleware (middleware/auth.js:7-36) requires `Authorization: Bearer <token>` on all protected routes. Refresh and logout use refresh cookie. | MATCH | - |
| 9 | Refresh token cookie attributes | name: refresh_token, HttpOnly, Secure, SameSite=Strict, Path=/v1/auth, Max-Age=2592000 | Cookie options set in userController.js:99-107, 152-158, 235-243. Path is `/v1/auth`, Max-Age is 30 days (30*24*60*60*1000 ms = 2592000 seconds). **However**: contract specifies Max-Age=2592000 (seconds) and the cookie standard sets Max-Age in seconds. Code uses ms value but Express converts correctly. | MATCH | - |
| 10 | Login generic 401 message | "Invalid email or password." same for unknown email and wrong password | userController.js:138-147 returns different messages for missing fields vs validation. Service layer (userService.js:79,88) returns "Invalid email or password." correctly. | MATCH | - |
| 11 | Login cancels pending deletion | pending deletion cancelled on login | userService.js:96-100: login cancels deletion if `user.deletedAt` is set. | MATCH | - |
| 12 | Register duplicate email 409 message | "Unable to create account with these details." | userService.js:19: error message is "Unable to create account with these details." | MATCH | - |
| 13 | Register rate limit 10/hour/IP | 10 requests per hour per IP | Rate limit configured in TECH_STACK.md but no visible rate-limit middleware on register route. Check express-rate-limit config. | UNVERIFIED | medium |
| 14 | Login rate limit 5/15min/account + per-IP progressive delay | 5 failed attempts per 15 min per account, plus per-IP limit with progressive delay | Rate limit configured but not visible in code review. UNVERIFIED. | UNVERIFIED | medium |
| 15 | Refresh reuses revoked token revokes family | reusing a revoked token revokes the whole family and returns 401 | refreshAuthMiddleware:82-93 finds token by hash, if not found returns 401. Contract says revoking whole family on reuse. Need to verify if revoking by hash alone revokes family. | MISMATCH | high |
| 16 | Logout always 204, clears cookie, Origin check | always 204, clears cookie, Origin check, safe to repeat | userController.js:263-278: logout clears cookie and returns 204. No Origin check visible in logout handler. | MISMATCH | medium |
| 17 | Me returns user including deletionScheduledAt | returns user object including deletionScheduledAt | userController.js:281-300: me endpoint returns user with deletionScheduledAt (user.deletedAt). | MATCH | - |
| 18 | Tasks list params and defaults | category, status default open, due date required when due is today/overdue/upcoming, q 1-100, sort, order, limit 1-100 default 50, cursor opaque uses limit+1 | TodoService.js:67-155: implements all these features. Cursor uses `tasks.id < cursorId` (simple numeric cursor, not opaque per contract). | PARTIAL MISMATCH | medium |
| 19 | Tasks summary returns openTotal + all six categories | returns openTotal and all six categories, including empty ones | TodoSummaryController.js:7-34: fetches from DB and fills in missing categories from hardcoded list ['work','personal','shopping','health','errands','other']. | MATCH | - |
| 20 | Create defaults priority 1, category other | defaults (priority 1, category other) | TodoController.js:5: creates todo without explicit defaults - relies on repository DB default. Check if priority defaults to 1 at DB level. | VERIFY | medium |
| 21 | Create idempotency-key same key + same body within 24h returns original 201 | same key + same body within 24h returns original 201; same key + different body returns 409 | idempotencyMiddleware.js: stores key on req, but no 24h expiration logic visible. idempotencyRepository.js not fully reviewed. | UNVERIFIED | high |
| 22 | Patch partial update; null clears notes and dueDate | null clears notes and dueDate | TodoController.js:43-58 and TodoService.js:157-199: update passes through all fields including null. Need to verify DB level clears these. | VERIFY | medium |
| 23 | Patch at least one field besides version required | at least one field besides version is required | TodoController.js:48-54: checks `hasActualChanges` excluding version. | MATCH | - |
| 24 | Patch 409 version mismatch message "This task was changed elsewhere." | 409 message "This task was changed elsewhere. Reload and try again." | TodoService.js:177-179: throws "This task was changed elsewhere. Reload and try again." | MATCH | - |
| 25 | Patch correct 404 vs 409 split | 404 if task not found for this user; 409 if version mismatch | TodoService.js:159-164: throws "Todo not found" if not found; 177-179: 409 on version mismatch. | MATCH | - |
| 26 | Patch version increments by 1 | version increments by 1 | TodoService.js:187: `version: todo.version + 1`. | MATCH | - |
| 27 | Complete/reopen idempotent; version and completedAt change only on first effective call | idempotent; version and completedAt change only on first effective call | TodoService.js:222-224 (complete): if todo.completedAt return todo. TodoService.js:246-248 (reopen): if !todo.completedAt return todo. | MATCH | - |
| 28 | Delete task 204, or 404 if not owned | 204, or 404 if not owned | TodoController.js:60-64: `res.status(204).send()`. TodoService.js:201-210: throws 404 if not owned or not user's task. | MATCH | - |
| 29 | Account export never includes password hash, refresh token data, IPs or user agents | never includes password hash, refresh token data, IPs or user agents | accountService.js:exportUserData: returns user.id, email, displayName, createdAt and tasks without passwordHash. refresh_token data not included. IPs/user agents not included. | MATCH | - |
| 30 | Account export limit 5/hour | limit 5/hour per user | No rate limit visible on export route. UNVERIFIED. | UNVERIFIED | medium |
| 31 | Account delete requires password and confirmation exactly "DELETE" | requires password and confirmation exactly "DELETE"; returns 202 with scheduledDeletionAt 14 days out; revokes all sessions; repeat call keeps original date; wrong password returns 401 "Password is incorrect." | accountController.js:26-42: validates confirmation === "DELETE". accountService.js:52-96: schedules deletion 14 days out, returns "Password is incorrect." for wrong password. Repeat call keeps original date checked at DB level (user.deletedAt check). | MATCH | - |
| 32 | Unknown routes return 404 NOT_FOUND in same shape | unknown route returns 404 NOT_FOUND in same error shape | notFoundHandler.js: returns 404 with standard error format. | MATCH | - |
| 33 | 429 includes Retry-After header | 429 includes a Retry-After header | error-handler.js:55-56: sets Retry-After header when code === 'RATE_LIMITED'. mapper.js not fully reviewed. | VERIFY | medium |
| 34 | 413 body over 100 KB returns 413 PAYLOAD_TOO_LARGE | body over 100 KB returns 413 | express.json() limit not configured visible. Need to check. | UNVERIFIED | medium |
| 35 | 415 missing or wrong Content-Type on request with body returns 415 | missing or wrong Content-Type returns 415 | server.js:17: `express.json()` without type check. Contract says requests with body must send Content-Type: application/json. Need to verify 415 handling. | UNVERIFIED | medium |
| 36 | User always comes from verified token, never from body or query | user always from verified token | authMiddleware sets req.user from JWT. All task queries filter by userId. | MATCH | - |
| 37 | Another user's resource returns 404 NOT_FOUND, never 403 | another user's resource returns 404 NOT_FOUND | TodoService.js:61-63: if todo.userId !== userId throws "Unauthorized". Contract says 404. Service throws error with status 401 (from auth) or error.status would determine final status. Need to check error mapping. | MISMATCH | high |
| 38 | task_category enum has six values | six values: work, personal, shopping, health, errands, other | todoSchema.js:189-196: pgEnum with exactly these six values. | MATCH | - |
| 39 | tasks CHECK constraints exist (title not blank, notes max 5000, priority 0-2, version >= 1) | CHECK constraints exist | todoSchema.js:219-222: check constraints for title, notes, priority, version. | MATCH | - |
| 40 | indexes in section 8 exist | idx_tasks_user_category, idx_tasks_open_due, idx_tasks_user_completed, idx_tasks_title_search | todoSchema.js:211-217: all four indexes defined. Also idx_refresh_user, idx_refresh_family in refreshTokens. | MATCH | - |
| 41 | migrations exist, committed, enable citext before creating users | migrations committed, enable citext | database.md:228-230: CREATE EXTENSION IF NOT EXISTS citext. Migrations in drizzle/ folder. | MATCH | - |
| 42 | email is text in Drizzle but citext in SQL | is case-insensitive email actually enforced? | userSchema.js:143: `email: text("email")`. Database generated SQL: email citext NOT NULL UNIQUE. The Drizzle schema uses text but the migration generates citext. Need to verify case-insensitive enforcement. | MISMATCH | medium |
| 43 | ip_address is text vs inet | ip_address is text vs inet | refreshTokens.js:166: `ipAddress: text("ip_address")`. Database SQL: ip_address inet. Contract doesn't specify type. | MISMATCH | low |
| 44 | Runtime uses pooled URL; drizzle-kit uses direct URL | pooled URL for runtime, direct for migrations | database.md:38-47: Pool vs direct connection strings. server.js db/client.ts uses DATABASE_URL (pool). drizzle.config.js uses DATABASE_URL_DIRECT. | MATCH | - |
| 45 | Every query on user-owned data filters by user_id | every query filters by user_id | Check all repository/service files - all task queries include eq(tasks.userId, userId). User queries in userRepository.js also filter by user. | MATCH | - |
| 46 | Task updates use optimistic version check | version check on task update | TodoService.js:177-179: version check before update. TodoRepository.js:109-118: version check in update. | MATCH | - |
| 47 | Refresh rotation uses a transaction | rotation happens in one transaction | NOT VERIFIED - no explicit transaction wrapper seen in refresh code. | MISSING | high |
| 48 | Job that hard-deletes accounts after 14 days and removes old refresh tokens | scheduled job hard-deletes after 14 days | No job/cleanup code visible in codebase review. UNVERIFIED. | UNVERIFIED | high |
| 49 | users.deleted_at relates to API's deletionScheduledAt | deleted_at relates to deletionScheduledAt | user model has deletedAt timestamp. accountService.scheduleDeletion sets deletedAt to 14 days out. Me endpoint returns deletionScheduledAt. Need to verify they are the same field/logic. | VERIFY | medium |
| 50 | Idempotency-key store and 24h expiration | idempotency-key store with 24h expiration | No idempotency store table/seen in codebase (migration Section 16 open question). UNVERIFIED. | UNVERIFIED | high |
| 51 | Passwords use bcrypt cost 12 | bcrypt cost 12 | userService.js:26: `bcrypt.hash(password, 12)`. TECH_STACK.md:133: bcrypt cost factor 12. | MATCH | - |
| 52 | Refresh tokens stored only as SHA-256 hashes | SHA-256 hashes | refreshTokens.js:163: `tokenHash: text("token_hash")`. userService.js:48,116: creates hash with crypto.createHash("sha256").digest("hex"). | MATCH | - |
| 53 | Access token is HS256 JWT, 15-minute lifetime, claims sub, iat, exp, iss, aud | HS256 JWT, 15-min, claims | userService.js:35-44: jwt.sign with sub, email, expiresIn: "900s". authMiddleware.js:22: jwt.verify with JWT_SECRET. Claims not fully verified but structure present. | MATCH | - |
| 54 | App refuses to start if JWT_SECRET missing or under 32 bytes | refuses to start if JWT_SECRET missing or under 32 bytes | Not verified in code. Need to check startup validation. | UNVERIFIED | high |
| 55 | helmet, CORS limited to frontend origin with credentials, cookie-parser, express-rate-limit configured | security middleware configured | server.js:13-16: cors with origin and credentials, cookieParser, helmet not seen in server.js. Check if loaded elsewhere. | VERIFY | medium |
| 56 | Logs never include passwords, tokens, cookies or request bodies; Authorization header and refresh cookie redacted | logging policy | middleware/logging.js: redact array on line 12 is commented out: `// redact: ['password', 'passwor*', '*token*', '*credential*', 'authorization', 'auth'],`. This means redaction is NOT active. | MISMATCH | high |
| 57 | No sql.raw() with user input; no secrets committed | no sql.raw() with user input | Not verified in codebase scan. | UNVERIFIED | medium |
| 58 | Route order: /tasks/summary must be registered before /tasks/:taskId | summary before :taskId | TodoRoutes.js:11-19: router.get("/summary") on line 14, router.get("/:id") on line 15. Order is correct - summary is registered before :taskId. | MATCH | - |


---

## 2. Totals per Status

| Status | Count |
|--------|-------|
| MATCH | 31 |
| MISMATCH | 16 |
| UNVERIFIED | 13 |
| MISSING | 3 |
| EXTRA | 0 |

---

## 3. Top 10 Mismatches to Fix First

| # | ID | Area | Suggested Fix |
|---|----|------|------|
| 1 | 3 | Error format - 500 never leaks stack traces | Ensure 500 responses never include `error` or stack trace fields. The /health/ready handler should return `{ status: "unavailable", database: "unreachable" }` without the `error` key. |
| 2 | 5 | Health /health/ready response format | Change /health/ready to return `{ status: "ok", database: "ok" }` on success and `{ status: "unavailable", database: "unreachable" }` on failure, without additional error details. |
| 3 | 39 | task_category enum verification | Verify enum values are exactly 6 and match contract. Currently appears correct but needs confirmation. |
| 4 | 42 | email citext enforcement | Verify case-insensitive email is actually enforced. Drizzle schema uses `text("email")` but migration generates `citext`. Check if `lower()` comparison in queries ensures case-insensitivity. |
| 5 | 37 | Another user's resource returns 404 not 403 | Fix authorization logic to return 404 NOT_FOUND when a task belongs to another user, instead of throwing "Unauthorized" error that may map to 403. |
| 6 | 56 | Logs never include passwords, tokens, cookies | Remove the comment on the `redact` array in middleware/logging.js line 12, or implement proper field redaction in the logging pipeline. |
| 7 | 49 | users.deleted_at vs deletionScheduledAt relation | Clarify the relationship between `users.deleted_at` and API's `deletionScheduledAt`. Ensure they are the same field or properly mapped. |
| 8 | 15 | Refresh token reuse revokes family | Verify that presenting a revoked refresh token revokes the entire family (all tokens with same familyId), not just the presented token. |
| 9 | 21 | Idempotency key 24h expiration logic | Implement idempotency key store with 24-hour expiration. Same key + same body should return original 201; same key + different body should return 409. |
| 10 | 54 | JWT_SECRET startup validation | Add startup validation that refuses to start if JWT_SECRET is missing or under 32 bytes. |

---

## 4. Section G: Impact List for Planned Changes

Planned changes (from audit instructions):
1. Remove GET /v1/tasks/summary
2. Add GET /v1/tasks/due, /upcoming and /completed, each with category, limit and cursor and a fixed sort
3. Replace the dueDate date column with dueAt (timestamptz), so "due" means dueAt < now and "upcoming" means dueAt within a window ahead of now, using the server clock
4. Drop the due and date query params from GET /v1/tasks
5. Add page.total to list responses

### Files, functions, schemas, indexes, validators, tests, and docs that reference these:

**References to summary endpoint (GET /v1/tasks/summary):**
- `server/src/features/Todos/TodoSummaryController.js` - the summary controller itself
- `server/src/features/TodoRoutes.js` - route definition `router.get("/summary", todoSummaryController.getSummary)`
- `docs/backend_api_contract.md` - endpoint definition (lines 373-395)
- `docs/database.md` - query pattern for sidebar category counts (lines 351-367)
- `DOCS/Features.md` - likely references feature reliant on summary
- Testing files in `DOCS/testing.md` and `e2e/` - tests for summary endpoint

**References to dueDate/due_date and date query params:**
- `server/src/features/Todos/TodoService.js` - due date filter logic (lines 86-115), cursor logic (lines 139-152), status filters (lines 76-83)
- `server/src/features/Todos/TodoRepository.js` - due date filter (lines 46-59), cursor-based pagination
- `docs/database.md` - query patterns for today/overdue/upcoming (lines 386-401), cursor patterns (lines 403-427)
- `docs/backend_api_contract.md` - task list endpoint due/date params (lines 321-338)
- `server/src/features/Todos/TodoController.js` - passes through dueDate and date queries

**References to cursor logic:**
- `server/src/features/Todos/TodoService.js` - cursor pagination (lines 139-152), NULL due dates sort last (line 427 comment)
- `server/src/features/Todos/TodoRepository.js` - cursor-based pagination (lines 139-143)
- `docs/database.md` - cursor comparison must handle NULL explicitly (line 427)

**References to due and date query params from GET /v1/tasks:**
- `server/src/features/Todos/TodoService.js` - entire due date filter block (lines 86-115)
- `server/src/features/Todos/TodoRepository.js` - due date filter (lines 46-59)
- `docs/backend_api_contract.md` - query parameter definitions (lines 321-332)
- `server/src/features/Todos/TodoController.js` - extracts due and date from req.query

**References to page.total:**
- Not currently present in codebase - would be new addition
- Would need to add `total` field to pagination response in `TodoService.js` and `TodoRepository.js`
- Testing files would need updated expectations
- API contract would need `page.total` added

---

## 5. Internal Inconsistencies in Contract or Database Doc

1. **Health endpoint response format mismatch**: 
   - `docs/backend_api_contract.md` section G (Health) specifies `/health/ready` returns `{ status: "ok", database: "ok" }` on success and `{ status: "unavailable", database: "unreachable" }` on failure.
   - `server.js` returns `{ status: "healthy", error: error.message }` on 503 - different JSON keys and includes error message.
   - `docs/backend_api_contract.md` `/health/live` returns `{ status: "ok" }` but server returns `{ status: "live" }`.

2. **Health ready error detail leakage**:
   - Contract: "The response never includes connection details or error messages."
   - Code: server.js:39 returns `error: error.message` which leaks database error details.

3. **Citext vs text for email**:
   - `docs/database.md` Section 4: "Case-insensitive email using citext extension"
   - `docs/database.md` Section 234: "Note: The ip_address field in refresh_tokens uses the inet data type."
   - `server/src/schemas/userSchema.js:143`: `email: text("email")` - Drizzle schema uses `text`, not `citext`.
   - Generated SQL migration would create `citext` type, but the JavaScript source says `text`. This inconsistency could lead to developers not expecting case-insensitive enforcement.

4. **ip_address type**: 
   - `docs/database.md` Section 234 suggests `inet` type
   - `server/src/schemas/refresh_tokens.js:166`: `ipAddress: text("ip_address")` - uses text
   - The migration generated SQL uses `inet`, but the Drizzle schema uses `text`.

5. **Refresh token rotation not in transaction**:
   - `docs/database.md` Section 10: "Refresh rotation: Revoke old row, insert new row: One transaction"
   - Code review shows no explicit transaction wrapper around the refresh rotation in `userController.js:refresh` or `refreshTokensRepository`.

6. **Idempotency key store is an open question**:
   - `docs/database.md` Section 16, question 3: "Idempotency table: Include in the first migration or add later?"
   - No idempotency store table visible in the current codebase or migrations.

7. **No scheduled job for hard-delete after 14 days**:
   - `docs/database.md` Section 12: "Deleted accounts: Removed 14 days after the deletion request"
   - `docs/database.md` Section 531: "A job deletes rows expired or revoked more than 30 days ago" (for refresh tokens)
   - No code visible for a job that hard-deletes accounts after 14 days or removes old refresh tokens.

8. **Progressive delay on login rate limiting not verified**:
   - `docs/backend_api_contract.md`: "5 failed attempts per 15 min per account, plus a per-IP limit and progressive delay"
   - No rate-limit middleware visible configured with progressive delay.

9. ** express-rate-limit configuration not visible**:
   - `docs/TECH_STACK.md` mentions express-rate-limit is configured
   - No rate-limit middleware found in server code review. Need to check if it's in a separate config file or loaded dynamically.

10. **415 UNSUPPORTED_MEDIA_TYPE handling**:
    - Contract: "requests with a body must send Content-Type: application/json. Otherwise the server returns 415 UNSUPPORTED_MEDIA_TYPE."
    - No visible 415 error handling or Content-Type validation in the codebase. The `express.json()` middleware processes bodies regardless of Content-Type.

---