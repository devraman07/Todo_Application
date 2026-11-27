# Testing Guide: Personal Todo App (v1.0)

This guide explains how we test the app, how to diagnose a failure on any route, and which fixed test data each test uses. It is written so that either of us can pick up a failing test and find the cause without asking the other.

It matches `API_CONTRACT.md`, `FRONTEND_API_CONTRACT.md`, `FEATURES.md`, and `TECH_STACK.md`.

---

## Table of Contents

- [Test Levels](#test-levels)
- [Tools and Commands](#tools-and-commands)
- [Test Environments](#test-environments)
- [Fixed Test Data](#fixed-test-data)
- [Diagnosing a Failure](#diagnosing-a-failure)
- [Route Test Plans](#route-test-plans)
  - [Auth](#auth-routes)
  - [Lists](#list-routes)
  - [Tasks](#task-routes)
  - [Account](#account-routes)
  - [Health](#health-routes)
- [Frontend Tests](#frontend-tests)
- [End-to-End Flows](#end-to-end-flows)
- [Security Tests](#security-tests)
- [Accessibility Tests](#accessibility-tests)
- [Writing a New Test](#writing-a-new-test)
- [Known Flaky Areas](#known-flaky-areas)

---

## Test Levels

| Level | Tool | Runs against | What it proves | Speed |
| --- | --- | --- | --- | --- |
| Unit | Vitest | Pure functions in memory | Service rules, token logic, Zod schemas, cursor encoding | Milliseconds |
| API (integration) | Vitest + Supertest | Real Express app and a Neon test branch | Each route's status, body, validation, auth, and ownership | Seconds |
| Frontend unit | Vitest + Testing Library | React components with mocked API | Form validation, rendering states, optimistic rollback | Milliseconds |
| End-to-end | Playwright | Running web app, API, and Neon staging branch | Critical user journeys in a real browser | Minutes |
| Accessibility | axe-core in Playwright | Each main page | WCAG 2.2 AA automated checks | Seconds per page |
| Security | Vitest + Supertest, `npm audit` | API | Ownership isolation, rate limits, token rules | Seconds |

**Coverage targets**

- Service layer: 80% line coverage (enforced in CI).
- Every route in the API contract: at least one success test and one failure test per documented status code.

---

## Tools and Commands

| Command | What it runs |
| --- | --- |
| `npm test` | Unit and API tests (Vitest) |
| `npm run test:watch` | Vitest in watch mode while developing |
| `npm run test:api -- tasks` | Only API tests whose file name matches `tasks` |
| `npm run test:web` | Frontend unit tests |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run test:e2e -- --headed --debug` | Playwright with a visible browser and step-through debugger |
| `npm run test:a11y` | axe checks inside the E2E suite |
| `npm run test:coverage` | Coverage report for the service layer |
| `npm audit --audit-level=high` | Dependency vulnerability check |

Environment variables for tests (in `.env.test`, never committed):

```bash
DATABASE_URL=postgresql://...pooler.../todo_test?sslmode=require
DATABASE_URL_DIRECT=postgresql://...ep-.../todo_test?sslmode=require
JWT_SECRET=test-secret-at-least-32-bytes-long-000000
JWT_ISSUER=todo-api-test
JWT_AUDIENCE=todo-web-test
FRONTEND_ORIGIN=http://localhost:5173
NODE_ENV=test
LOG_LEVEL=silent
```

`LOG_LEVEL=silent` keeps test output clean. Set it to `debug` when diagnosing (see below).

---

## Test Environments

| Environment | Database | When used |
| --- | --- | --- |
| Local | Developer's Neon dev branch | Writing and running tests on your machine |
| CI (pull request) | A fresh Neon branch created from `staging`, deleted after the run | Every pull request |
| Staging | `staging` branch | E2E tests run after merge to `main`, before production deploy |

**Isolation rules**

- Each test file resets its own data. Tests never depend on rows left by another file.
- API tests run in a single worker (`--pool=forks --poolOptions.forks.singleFork`) to avoid cross-file interference on the shared branch.
- The reset helper deletes rows in this order: `tasks`, `lists`, `refresh_tokens`, `users`. Then it reseeds the fixtures in this document.
- The test reset helper refuses to run unless `NODE_ENV=test` and the database host is not the production host.

---

## Fixed Test Data

All tests use the fixtures below. Using fixed IDs and a fixed date means a failing assertion always points to the same record, and results are reproducible.

### Reference date

All "today"-based tests use this date, passed explicitly with the `date` query parameter. Tests never read the real clock for due-date logic.

```
TEST_TODAY = 2026-11-28
```

### Users

| Key | ID | Email | Password | Display name | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `alice` | `11111111-1111-4111-8111-111111111111` | `alice@test.local` | `alice-test-password-1` | Alice | Active | Main test user; owns most fixtures |
| `bob` | `22222222-2222-4222-8222-222222222222` | `bob@test.local` | `bob-test-password-22` | Bob | Active | Used for cross-user (ownership) tests |
| `pending` | `33333333-3333-4333-8333-333333333333` | `pending@test.local` | `pending-test-pw-333` | Pending | Scheduled for deletion | `deleted_at` set to 2026-11-20; deletion due 2026-12-04 |

Passwords are 20 characters or fewer, so they are valid under the 12 to 72 byte rule. Fixtures are seeded with bcrypt cost 4 in test mode to keep tests fast. Production uses cost 12.

### Lists

| Key | ID | Owner | Name | isInbox | position | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `aliceInbox` | `aaaaaaaa-0000-4000-8000-000000000000` | alice | Inbox | true | 0 | Created by registration |
| `aliceWork` | `aaaaaaaa-0000-4000-8000-000000000001` | alice | Work | false | 1 | Has open and completed tasks |
| `aliceHome` | `aaaaaaaa-0000-4000-8000-000000000002` | alice | Home | false | 2 | Empty list (for delete and empty-state tests) |
| `aliceProject` | `aaaaaaaa-0000-4000-8000-000000000003` | alice | Website Redesign | false | 3 | Used for "move task" tests |
| `bobInbox` | `bbbbbbbb-0000-4000-8000-000000000000` | bob | Inbox | true | 0 | Bob's own list, for ownership tests |
| `bobWork` | `bbbbbbbb-0000-4000-8000-000000000001` | bob | Work | false | 1 | Target for cross-user access tests |
| `pendingInbox` | `cccccccc-0000-4000-8000-000000000000` | pending | Inbox | true | 0 | Owned by the pending-deletion user |

Note: `Work` is also Bob's list name. Names are unique per user, not globally, so this is valid. A test asserts that creating "Work" for Alice succeeds even though Bob has one.

### Tasks (alice)

| Key | ID | List | Title | Priority | dueDate | completedAt | version | Purpose |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `taskOverdue` | `dddddddd-0000-4000-8000-000000000001` | Work | Submit timesheet | 2 | 2026-11-25 | null | 1 | Appears in Overdue and Today |
| `taskToday` | `dddddddd-0000-4000-8000-000000000002` | Work | Reply to client email | 1 | 2026-11-28 | null | 1 | Appears in Today |
| `taskUpcoming` | `dddddddd-0000-4000-8000-000000000003` | Work | Prepare Q1 roadmap | 0 | 2026-12-05 | null | 2 | Appears in Upcoming; version 2 for conflict tests |
| `taskNoDate` | `dddddddd-0000-4000-8000-000000000004` | Inbox | Call the dentist | 1 | null | null | 1 | Appears in Inbox, not in date views |
| `taskCompleted` | `dddddddd-0000-4000-8000-000000000005` | Work | Send invoice | 1 | 2026-11-20 | 2026-11-21T10:00:00.000Z | 3 | Appears only in Completed |
| `taskProject1` | `dddddddd-0000-4000-8000-000000000006` | Website Redesign | Write homepage copy | 2 | 2026-12-02 | null | 1 | Project list example |
| `taskProject2` | `dddddddd-0000-4000-8000-000000000007` | Website Redesign | Choose color palette | 1 | null | 2026-11-27T08:00:00.000Z | 2 | Completed project task |
| `taskSearchable` | `dddddddd-0000-4000-8000-000000000008` | Inbox | Buy quarterly groceries | 1 | null | null | 1 | Title search target (`groceries`) |

### Tasks (bob)

| Key | ID | List | Title | Notes |
| --- | --- | --- | --- | --- |
| `bobTask` | `eeeeeeee-0000-4000-8000-000000000001` | bobWork | Bob's private task | Must never be returned to Alice |

### Refresh tokens

Tests that need a live session create one through `POST /v1/auth/login`. Fixture rows are not inserted directly, so token hashing is exercised by every test that logs in.

### Seed function outline

```js
// test/fixtures/seed.js
export async function resetAndSeed(db) {
  await db.delete(tasks);
  await db.delete(lists);
  await db.delete(refreshTokens);
  await db.delete(users);

  await db.insert(users).values([/* alice, bob, pending from the table above */]);
  await db.insert(lists).values([/* lists from the table above */]);
  await db.insert(tasks).values([/* tasks from the table above */]);
}

export const TEST_TODAY = '2026-11-28';
```

Call `resetAndSeed` in `beforeEach` in every API test file that writes data. Read-only test files may call it in `beforeAll`.

### Helper to get a token

```js
// test/fixtures/auth.js
export async function loginAs(app, user) {
  const res = await request(app)
    .post('/v1/auth/login')
    .send({ email: user.email, password: user.password });
  const cookie = res.headers['set-cookie'];
  return { accessToken: res.body.accessToken, cookie };
}
```

---

## Diagnosing a Failure

Start here whenever a test fails or a bug is reported. Work through the steps in order.

### Step 1: Read the failing assertion

Vitest prints the expected and actual values. Identify which layer failed:

| Failure looks like | Layer | Go to |
| --- | --- | --- |
| `expected 201 to be 400` | Validation | Route's Zod schema |
| `expected 404 to be 200` | Ownership or lookup | Service lookup filter, `user_id` check |
| `expected 401` | Auth middleware or token | Token claims and middleware |
| `expected 409` but got `201` | Idempotency or conflict check | Version check, idempotency store |
| Timeout or `ECONNREFUSED` | Server did not start | Environment variables, port, startup error |
| `relation "tasks" does not exist` | Migrations not applied | Run `drizzle-kit migrate` on the test branch |
| `null value in column` | Missing field in fixture | Fixture table in this document |

### Step 2: Reproduce with the request ID

Every API response includes `X-Request-Id`, and every error body includes `requestId`. Test helpers print both on failure.

To see the server-side trace for one request:

```bash
LOG_LEVEL=debug npm run test:api -- tasks -t "rejects blank title"
```

Search the output for the request ID. The log for that request contains, in order:

1. The incoming method, path, and query (body fields are redacted for passwords and tokens)
2. The authenticated user ID (from `req.user.id`)
3. The service call and its outcome
4. The database query text and duration (at `debug` level)
5. The response status and duration

If a line is missing, the failure happened before that step. For example, no "service call" line means validation or authentication rejected the request.

### Step 3: Inspect the database state

Run the reset and seed once, then query directly against the test branch:

```bash
npm run db:seed:test
psql "$DATABASE_URL_DIRECT" -c "select id, title, user_id, list_id, version from tasks where user_id = '11111111-1111-4111-8111-111111111111';"
```

Common checks:

- Does the row exist at all? If not, the write failed or was rolled back.
- Does `user_id` match the user who made the request? A mismatch explains a `404`.
- Does `version` match what the test sent? A mismatch explains a `409`.
- Does `list_id` belong to the same `user_id`? The composite foreign key rejects a mismatch with a database error that the service should turn into `404`.

### Step 4: Check the auth path

Decode the access token (it is a JWT, so the payload is readable without the secret):

```bash
echo "<token>" | cut -d. -f2 | base64 -d 2>/dev/null
```

Check:

- `sub` equals the expected user ID
- `iss` and `aud` match `JWT_ISSUER` and `JWT_AUDIENCE`
- `exp` is in the future

If the token is fine but the request still gets `401`, check that the middleware loads the user and rejects `deleted_at` users.

### Step 5: Isolate the layer

Tests are split by layer for this reason. Run the narrowest test that reproduces the problem:

| Suspicion | Run |
| --- | --- |
| Schema or validation | Unit test for the Zod schema |
| Service rule | Unit test for the service (with a fake repository) |
| SQL or ownership | Repository test against the test branch |
| Route wiring, status codes | API test for that route |
| Browser behavior | Playwright test with `--headed --debug` |

### Step 6: Frontend-specific diagnosis

| Symptom | Check |
| --- | --- |
| Request has no `Authorization` header | Token store empty; refresh did not run before the query |
| Request sent to wrong host | `VITE_API_URL` value; dev proxy configuration |
| Cookie not sent on `/v1/auth/refresh` | `SameSite=Strict`, `Path=/v1/auth`, and `credentials: 'include'` in `apiRequest` |
| Page stuck on loading | Query error not surfaced; check the TanStack Query devtools for `status: 'error'` |
| Optimistic change never reverts | `onError` snapshot restore missing; check the mutation's `onError` |
| Filter results wrong on Today | `date` query param; check the browser's local date and the value sent |
| Duplicate task after retry | `Idempotency-Key` regenerated on each click instead of once per form |

Frontend tests can record the API calls they make. Use Playwright's network log (`page.on('request')`) to see the exact URL, headers, and body.

### Step 7: Record the diagnosis

When a bug is found, add a regression test before fixing it. Name the test after the symptom, not the fix, for example `returns 404 when moving a task to another user's list`. Link the bug in the test's comment.

---

## Route Test Plans

For each route, the table lists the test cases, the fixture used, the expected result, and the most likely cause if the test fails.

Conventions used below:

- `alice`, `bob`, and `pending` refer to the users above.
- Tokens are obtained with `loginAs`.
- "Diagnose" points to the first place to look when the test fails.

---

### Auth Routes

#### POST /v1/auth/register

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| R1 | Creates user and Inbox | `{ email: "new@test.local", password: "new-user-password-1", displayName: "New" }` | `201`, body has `user`, `accessToken`, `expiresIn: 900`; refresh cookie set; Inbox list exists in DB | Transaction in service; Inbox insert missing |
| R2 | Normalizes email | `email: "  NEW@Test.LOCAL "` | `201`, stored and returned as `new@test.local` | Trim and lowercase in schema preprocess |
| R3 | Rejects duplicate email | `email: "alice@test.local"` | `409 CONFLICT`, generic message | Unique constraint mapping in error handler |
| R4 | Rejects short password | `password: "short"` | `400 VALIDATION_FAILED`, `details[0].field === "password"` | Password rule in shared schema |
| R5 | Rejects password over 72 bytes | 73-byte password | `400 VALIDATION_FAILED` | Byte length check, not character length |
| R6 | Rejects common password | `password: "password12345"` | `400 VALIDATION_FAILED` | Common-password list loaded |
| R7 | Rejects invalid email | `email: "not-an-email"` | `400`, field `email` | Email regex or validator |
| R8 | Rate limited | 11 requests from one IP within an hour | 11th returns `429` with `Retry-After` | Rate-limit middleware not mounted on this route |
| R9 | Stores bcrypt hash, not password | Register, then read `password_hash` | Hash starts with `$2b$`; does not equal the password | Hashing step skipped |

#### POST /v1/auth/login

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| L1 | Logs in alice | `alice`'s email and password | `200`, `accessToken`, `user.id` = alice, `deletionCancelled: false`; `Set-Cookie` has `HttpOnly; Secure; SameSite=Strict; Path=/v1/auth` | Cookie options; bcrypt compare |
| L2 | Wrong password | alice's email, wrong password | `401`, message "Invalid email or password." | Message must not differ from unknown-email case |
| L3 | Unknown email | `nobody@test.local`, any password | `401`, same message as L2 | Enumeration leak if message differs |
| L4 | Case-insensitive email | `ALICE@TEST.LOCAL` | `200` | `citext` column or lowercasing |
| L5 | Validation | `{ email: "x" }` | `400`, field `password` missing | Schema required fields |
| L6 | Rate limit after failures | 5 wrong passwords for alice, then correct password | `429` on the 6th attempt | Per-account counter; reset window |
| L7 | Cancels pending deletion | `pending`'s email and password | `200`, `deletionCancelled: true`, `deletionScheduledAt` now `null` | `deleted_at` clear logic in login service |
| L8 | Timing parity (smoke) | Time L2 and L3 over 20 runs each | Medians within 50 ms of each other | bcrypt skipped on unknown email |

#### POST /v1/auth/refresh

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| F1 | Rotates token | Cookie from L1, `Origin: http://localhost:5173` | `200`, new `accessToken`; new `Set-Cookie`; old token row has `revoked_at` | Rotation logic |
| F2 | Reuse detection | Use the old cookie from F1 again | `401`; every token with that `family_id` now revoked | Family revocation not applied |
| F3 | Missing cookie | No cookie | `401 UNAUTHENTICATED` | Cookie parser not mounted |
| F4 | Wrong origin | `Origin: https://evil.example` | `403 FORBIDDEN` | Origin check order |
| F5 | Expired token | Set `expires_at` to the past in DB, then call | `401` | Expiry comparison |
| F6 | Missing origin | No `Origin` header | `403` | Origin check missing for empty origin |

#### POST /v1/auth/logout

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| O1 | Logs out | Cookie from L1 | `204`; `Set-Cookie` clears cookie (`Max-Age=0`); family revoked | Revocation not run |
| O2 | Idempotent | Call O1 twice | `204` both times | Second call errors on missing row |
| O3 | No cookie | No cookie | `204` | Should not require a cookie |
| O4 | Wrong origin | Bad `Origin` header | `403` | Origin check |

#### GET /v1/auth/me

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| M1 | Returns current user | Alice's access token | `200`, `user.id` = alice, no `passwordHash` field | Field selection; hash leaked |
| M2 | No token | No `Authorization` header | `401` | Middleware order |
| M3 | Malformed token | `Bearer abc` | `401` | JWT verify error handling |
| M4 | Expired token | Token signed with `exp` in the past | `401` | `exp` check |
| M5 | Wrong audience | Token with `aud: "other"` | `401` | `aud` validation |
| M6 | Pending-deletion user | Token for `pending` user | `200` with `deletionScheduledAt` set (login is blocked, but existing tokens still read `me` until expiry) | Confirm decision; see Known Flaky Areas |

---

### List Routes

#### GET /v1/lists

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| LS1 | Returns alice's lists | Alice's token | `200`; 4 lists (Inbox, Work, Home, Website Redesign); Inbox first | Ordering by `position` |
| LS2 | Counts are correct | Alice's token | Work: `openTaskCount: 3`, `completedTaskCount: 1`. Inbox: `openTaskCount: 2`, `completedTaskCount: 0` (`taskNoDate`, `taskSearchable`). Website Redesign: `openTaskCount: 1`, `completedTaskCount: 1`. | Count filter; `completed_at` null check |
| LS3 | Does not include bob's lists | Alice's token | No list with `bobWork` or `bobInbox` ID | Missing `user_id` filter |
| LS4 | Empty list has zero counts | Alice's token | Home: `openTaskCount: 0`, `completedTaskCount: 0` | LEFT JOIN vs INNER JOIN |
| LS5 | Unauthenticated | No token | `401` | Auth middleware |

Expected counts for alice (from the task fixtures): Inbox has `taskNoDate` and `taskSearchable` open, so `openTaskCount: 2`. Work has `taskOverdue`, `taskToday`, `taskUpcoming` open (3), and `taskCompleted` completed (1). Website Redesign has `taskProject1` open (1) and `taskProject2` completed (1).

#### POST /v1/lists

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| LC1 | Creates list | `{ name: "Gym" }` | `201`, `position` = max + 1 (5), counts zero | Position calculation |
| LC2 | Trims name | `{ name: "  Gym  " }` | `201`, `name: "Gym"` | Trim in schema |
| LC3 | Duplicate name, same user | `{ name: "work" }` (case differs) | `409 CONFLICT` | Case-insensitive uniqueness |
| LC4 | Same name, different user | Bob creates `Gym` after alice | `201` for bob | Uniqueness scoped to user |
| LC5 | Blank name | `{ name: "   " }` | `400`, field `name` | Blank check after trim |
| LC6 | Name too long | 101 characters | `400`, field `name` | Length check |
| LC7 | Missing name | `{}` | `400`, field `name` | Required field |

#### PATCH /v1/lists/:listId

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| LU1 | Renames | `aliceHome`, `{ name: "Home and Family" }` | `200`, new name | Update clause |
| LU2 | Reorders | `aliceProject`, `{ position: 0 }` | `200`, `position: 0` | Position update |
| LU3 | Empty body | `aliceHome`, `{}` | `400` | "At least one field" rule |
| LU4 | Rename Inbox | `aliceInbox`, `{ name: "Later" }` | `403 FORBIDDEN` | Inbox guard |
| LU5 | Another user's list | `bobWork` with alice's token | `404 NOT_FOUND` | Ownership filter |
| LU6 | Duplicate name | `aliceHome`, `{ name: "Work" }` | `409` | Uniqueness check |
| LU7 | Non-UUID path | `/v1/lists/not-a-uuid` | `400`, field `listId` | Path param validation |

#### DELETE /v1/lists/:listId

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| LD1 | Deletes empty list | `aliceHome` | `200`, `{ deleted: true, movedTaskCount: 0 }` | Delete clause |
| LD2 | Moves tasks to Inbox | `aliceProject` | `200`, `movedTaskCount: 2`; `taskProject1` and `taskProject2` now have `listId` = `aliceInbox` | Move step missing or outside transaction |
| LD3 | Moved tasks keep data | After LD2, read `taskProject2` | `completedAt` unchanged, `version` incremented to 3 | Version bump; completion overwritten |
| LD4 | Delete Inbox | `aliceInbox` | `403 FORBIDDEN`, Inbox still exists | Guard |
| LD5 | Another user's list | `bobWork` | `404`; bob's tasks unchanged | Ownership |
| LD6 | Rollback on failure | Inject a failure after the move (test double) | Tasks remain in original list; list still exists | Transaction boundary |

**Note:** LD2 and LD6 modify fixtures. Run them in a `beforeEach` that reseeds.

---

### Task Routes

#### GET /v1/tasks

| # | Test | Query | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TL1 | Default open tasks | none | `200`; only open tasks; sorted by `dueDate` asc, nulls last | Default status; nulls ordering |
| TL2 | Today view | `due=today&date=2026-11-28` | Returns `taskOverdue` and `taskToday` (due on or before the date, open) | Date comparison |
| TL3 | Overdue view | `due=overdue&date=2026-11-28` | Returns `taskOverdue` only | Strict less-than |
| TL4 | Upcoming view | `due=upcoming&date=2026-11-28` | Returns `taskUpcoming` and `taskProject1` (2026-12-02 and 2026-12-05) in date order | Strict greater-than |
| TL5 | No-date view | `due=none` | Returns `taskNoDate`, `taskSearchable` | Null check |
| TL6 | Completed | `status=completed` | Returns `taskCompleted` and `taskProject2` | Completed filter |
| TL7 | All | `status=all` | Every alice task (8) | Status filter |
| TL8 | Title search | `q=groceries&status=all` | Returns `taskSearchable` only | Full-text query |
| TL9 | Search with no match | `q=zzzz` | `200`, empty `data`, `hasMore: false` | Empty result handling |
| TL10 | List filter | `listId=aliceWork` | Only Work tasks | `listId` filter |
| TL11 | Another user's list | `listId=bobWork` | `404 NOT_FOUND` | List ownership check |
| TL12 | Pagination | `limit=2`, then follow `nextCursor` | Page 1 has 2 items and `hasMore: true`; page 2 has no duplicates | Cursor encoding, tie-breaker |
| TL13 | Limit too large | `limit=101` | `400`, field `limit` | Max 100 |
| TL14 | Bad enum | `status=done` | `400`, field `status` | Enum validation |
| TL15 | Missing date | `due=today` (no `date`) | `400`, field `date` | Conditional validation |
| TL16 | Tampered cursor | `cursor=garbage` | `400` | Cursor decode error handling |
| TL17 | Isolation | Bob's token, `status=all` | Only `bobTask`; no alice tasks | `user_id` filter |

**Expected alice task counts (for reference):** 8 tasks in total. 6 are open (`taskOverdue`, `taskToday`, `taskUpcoming`, `taskNoDate`, `taskProject1`, `taskSearchable`). 2 are completed (`taskCompleted`, `taskProject2`). Recount if fixtures change.

#### POST /v1/tasks

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TC1 | Creates in Inbox by default | `{ title: "New task" }` | `201`, `listId` = `aliceInbox`, `priority: 1`, `version: 1` | Default list logic |
| TC2 | Creates in a given list | `{ title: "Draft", listId: "aaaaaaaa-...0001" }` | `201`, `listId` = `aliceWork` | List assignment |
| TC3 | Full payload | title, notes, priority 2, dueDate `2026-12-01`, listId Work | `201`, all fields echoed | Mapping |
| TC4 | Blank title | `{ title: "  " }` | `400`, field `title` | Trim then check |
| TC5 | Title too long | 256 characters | `400`, field `title` | Length |
| TC6 | Notes too long | 5001 characters | `400`, field `notes` | Length |
| TC7 | Bad priority | `priority: 3` | `400`, field `priority` | Range |
| TC8 | Bad date | `dueDate: "2026-02-30"` | `400`, field `dueDate` | Real date check, not just format |
| TC9 | Another user's list | `listId: bobWork` | `404 NOT_FOUND` | Same-owner check |
| TC10 | Idempotent retry | Same `Idempotency-Key` and body, twice | Both `201`, same `id`; one row in DB | Key store |
| TC11 | Key reused with different body | Same key, different title | `409 CONFLICT` | Body hash comparison |
| TC12 | Unauthenticated | No token | `401` | Middleware |
| TC13 | Null notes | `notes: null` | `201`, `notes: null` | Nullable handling |

#### GET /v1/tasks/:taskId

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TG1 | Own task | `taskToday`, alice | `200`, full task object | Mapping |
| TG2 | Another user's task | `bobTask`, alice | `404` | Ownership |
| TG3 | Not a UUID | `/v1/tasks/abc` | `400`, field `taskId` | Path validation |
| TG4 | Missing task | Random valid UUID | `404` | Not-found mapping |

#### PATCH /v1/tasks/:taskId

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TP1 | Updates title | `taskToday`, `{ title: "Reply to Acme", version: 1 }` | `200`, `version: 2`, title updated | Version bump |
| TP2 | Clears due date | `taskToday`, `{ dueDate: null, version: 1 }` | `200`, `dueDate: null` | Null vs undefined |
| TP3 | Omitted field unchanged | `taskToday`, `{ priority: 2, version: 1 }` | `200`, `title` unchanged | Partial update logic |
| TP4 | Stale version | `taskUpcoming`, `{ title: "x", version: 1 }` (current is 2) | `409 CONFLICT` | Version check |
| TP5 | No version sent | `taskToday`, `{ title: "x" }` | `200` | Version optional |
| TP6 | Moves list | `taskToday`, `{ listId: aliceHome, version: 1 }` | `200`, new `listId` | Cross-list move |
| TP7 | Moves to another user's list | `taskToday`, `{ listId: bobWork }` | `404` | Same-owner check |
| TP8 | Completion unchanged | `taskToday`, `{ title: "x", version: 1 }` | `completedAt` still `null` | Title update must not touch completion |
| TP9 | Empty body | `{}` | `400` | At least one field |
| TP10 | Another user's task | `bobTask` | `404` | Ownership |
| TP11 | Version included but no changes | `{ version: 1 }` | `400` | Empty patch detection |

#### POST /v1/tasks/:taskId/complete

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TK1 | Completes open task | `taskToday` | `200`, `completedAt` set, `version: 2` | Completion write |
| TK2 | Idempotent | Complete twice | Second call `200`, `completedAt` unchanged, `version` still 2 | Overwrites timestamp on repeat |
| TK3 | Another user's task | `bobTask` | `404` | Ownership |
| TK4 | Not a UUID | `/v1/tasks/x/complete` | `400` | Path validation |

#### POST /v1/tasks/:taskId/reopen

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TR1 | Reopens completed task | `taskCompleted` | `200`, `completedAt: null`, `version: 4` | Clear write |
| TR2 | Idempotent | Reopen an open task | `200`, unchanged | Version should not bump on no-op |
| TR3 | Another user's task | `bobTask` | `404` | Ownership |

#### DELETE /v1/tasks/:taskId

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| TD1 | Deletes | `taskNoDate` | `204`; `GET` returns `404` afterward | Delete clause |
| TD2 | Another user's task | `bobTask` with alice's token | `404`; row still exists | Ownership |
| TD3 | Already deleted | Delete twice | Second call `404` | Not-found mapping |

---

### Account Routes

#### GET /v1/account/export

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| EX1 | Downloads JSON | Alice's token | `200`, `Content-Type: application/json`, `Content-Disposition: attachment; filename="todo-export-…json"`; contains 4 lists and 8 tasks | Headers; query scope |
| EX2 | No sensitive fields | Alice's token | Response contains no `passwordHash`, `tokenHash`, `ipAddress`, `userAgent` | Field selection |
| EX3 | Only alice's data | Alice's token | No `bobWork` or `bobTask` IDs anywhere in the body | Ownership filter |
| EX4 | Unauthenticated | No token | `401` | Middleware |
| EX5 | Rate limit | 6 requests within one hour | 6th returns `429` | Rate limit on this route |
| EX6 | Empty account | A new user with only Inbox | Contains 1 list, 0 tasks | Empty array handling |

#### DELETE /v1/account

| # | Test | Input | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| AD1 | Schedules deletion | Alice's token; `{ password: "alice-test-password-1", confirmation: "DELETE" }` | `202`, `scheduledDeletionAt` ≈ now + 14 days | Date math |
| AD2 | Revokes sessions | After AD1, use alice's old refresh cookie | `401` | Revocation step |
| AD3 | Repeat request | Call AD1 again | `202` with the same `scheduledDeletionAt` | Date reset bug |
| AD4 | Wrong password | `password: "wrong"` | `401`, message "Password is incorrect." | bcrypt compare |
| AD5 | Wrong confirmation | `confirmation: "delete"` (lowercase) | `400`, field `confirmation` | Exact match |
| AD6 | Missing fields | `{}` | `400` | Required fields |
| AD7 | Unauthenticated | No token | `401` | Middleware |

**Note:** AD1 through AD3 change alice's state. Run them against a fresh reseed, or use the `bob` user, which is safe to modify.

---

### Health Routes

| # | Test | Request | Expected | Diagnose if failing |
| --- | --- | --- | --- | --- |
| H1 | Live | `GET /health/live` | `200`, `{ status: "ok" }` | Process not starting |
| H2 | Ready with database | `GET /health/ready` | `200`, `{ status: "ok", database: "ok" }` | Pool or `DATABASE_URL` |
| H3 | Ready with database down | Stop DB or set a bad `DATABASE_URL` in a separate test process | `503`, `{ status: "unavailable", database: "unreachable" }`, no connection details in body | Error leak in response |
| H4 | No auth required | No token | Same as H1/H2 | Auth applied by mistake |
| H5 | Not rate limited | 100 rapid requests | All `200` | Rate limit applied to health |

---

### Unknown Routes and Global Behavior

| # | Test | Request | Expected |
| --- | --- | --- | --- |
| G1 | Unknown path | `GET /v1/nope` | `404 NOT_FOUND`, standard error body with `requestId` |
| G2 | Bad JSON | `POST /v1/tasks` with body `{bad` | `400 INVALID_JSON` |
| G3 | Wrong content type | `POST /v1/tasks` with `text/plain` | `415 UNSUPPORTED_MEDIA_TYPE` |
| G4 | Body too large | 101 KB JSON | `413 PAYLOAD_TOO_LARGE` |
| G5 | Request ID header | Any request | `X-Request-Id` present and matches `requestId` in any error body |
| G6 | Security headers | Any response | `Strict-Transport-Security`, `X-Content-Type-Options: nosniff` present |
| G7 | CORS | Preflight from `http://localhost:5173` | Allowed with credentials; other origins rejected |
| G8 | Internal error hidden | Force a thrown error in a test route | `500 INTERNAL_ERROR`, no stack trace in body |

---

## Frontend Tests

Frontend unit tests use Testing Library and a mocked `apiRequest`. They check the UI's response to each API state, not the API itself.

| Component or page | Test | Mock response | Expected UI |
| --- | --- | --- | --- |
| Login form | Shows generic error | `401 UNAUTHENTICATED` | "Invalid email or password." shown; password cleared |
| Login form | Rate limit countdown | `429` with `Retry-After: 30` | Submit disabled; "Try again in 30 seconds" |
| Register form | Field errors | `400 VALIDATION_FAILED`, field `password` | Error under password field; announced to screen readers |
| Task form | Idempotency key stable | Submit twice after network failure | Same key sent both times |
| Task row | Complete with rollback | `POST complete` fails | Row returns to open; toast shown |
| Task row | Delete with rollback | `DELETE` fails | Row reappears |
| Task detail | Version conflict | `409` on PATCH | "changed elsewhere" dialog with Reload |
| Today view | Date sent | Browser date mocked to `2026-11-28` | Request includes `date=2026-11-28` |
| Sidebar | Counts update | Complete a task | `lists.all` refetched; count drops by 1 |
| Export | Blob download | Mock 200 with blob | Download triggered with filename from header |
| Delete account | Button disabled until typed | Input `delete` | Button disabled; `DELETE` enables it |
| App start | Refresh before render | `refresh` returns 401 | Redirected to `/login?reason=expired` |

---

## End-to-End Flows

Playwright tests run in Chromium, Firefox, and WebKit on staging. Each test creates its own user with a unique email (`e2e-<timestamp>@test.local`) so tests don't share state.

| # | Flow | Steps | Pass condition |
| --- | --- | --- | --- |
| E2E-1 | New user onboarding | Register, land on Today, see Inbox in sidebar | URL is `/today`; Inbox visible |
| E2E-2 | Create and complete a task | Quick-add "Pay rent" on Inbox, check it | Task moves to completed; count updates |
| E2E-3 | Project list workflow | Create "Website Redesign", add 3 tasks, complete 2 | List header shows 1 open, 2 completed |
| E2E-4 | Due-date views | Add a task due today and one overdue | Both on Today; overdue one on Overdue |
| E2E-5 | Search | Search a word in a title | Result listed; empty query shows no results |
| E2E-6 | Session restore | Reload the page while logged in | Still logged in; no login prompt |
| E2E-7 | Session expiry | Clear the access token via test hook, then navigate | Refresh runs silently; page loads |
| E2E-8 | Export | Click Export in Settings | Downloaded file parses as JSON with the user's data |
| E2E-9 | Delete account | Settings, delete with password and `DELETE` | Logged out; notice shows the date |
| E2E-10 | Cross-tab logout | Log out in one tab | Second tab goes to `/login` |
| E2E-11 | Offline | Set browser offline, try to create a task | Offline banner; action disabled with message |
| E2E-12 | Mobile drawer | 375 px viewport, open menu, navigate | Drawer closes; focus returns to menu button |

**Test user cleanup:** an afterAll hook calls a test-only endpoint or a script that deletes users with the `e2e-` prefix. This script is blocked in production.

---

## Security Tests

| # | Test | Method | Pass condition |
| --- | --- | --- | --- |
| S1 | Horizontal access | Alice requests every Bob resource by ID (list, task, PATCH, DELETE) | All return `404`, none return data |
| S2 | Mass assignment | Send `userId` in POST and PATCH bodies | Ignored or rejected; task owner unchanged |
| S3 | Token tampering | Modify `sub` in a JWT and re-sign with a wrong key | `401` |
| S4 | Algorithm confusion | Send a token with `alg: none` | `401` |
| S5 | Cookie flags | Inspect `Set-Cookie` on login | `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/v1/auth` |
| S6 | Refresh from wrong origin | Call refresh with a foreign `Origin` | `403` |
| S7 | Login rate limit | 6 failures on one account | `429` |
| S8 | SQL injection | Put `' OR 1=1 --` in `q`, `title`, `name` | Treated as literal text; no extra rows |
| S9 | Oversized body | 200 KB body | `413` |
| S10 | Dependency audit | `npm audit --audit-level=high` in CI | Exit code 0 |
| S11 | Error leakage | Trigger `500` on purpose | No stack trace or SQL in response |
| S12 | Secrets in logs | Log in, search logs for the password and refresh token | Neither appears |

S1 and S2 are the most important. They guard the core rule that every query filters by `user_id`.

---

## Accessibility Tests

axe-core runs on each of these pages in Playwright, with both light and dark themes:

- Register, Login
- Today, Upcoming, Overdue, Inbox, a list page, Completed, Search
- Settings
- Task creation dialog and task detail panel (opened in the test)
- Delete list and delete account dialogs

**Pass condition:** no violations at WCAG 2.2 AA. Known exceptions must be listed in the test file with a reason and an issue link. Manual screen reader checks are separate and recorded in the release checklist.

---

## Writing a New Test

1. Name the test after the behavior: "returns 404 when task belongs to another user".
2. Use fixtures from this document. If you need a new record, add it to the fixture tables here first.
3. Call `resetAndSeed` in `beforeEach` if the test writes data.
4. Assert the status code first, then the body, then the database state if the test writes.
5. Check ownership (`404`) for every route that takes an ID.
6. Put the request ID in the failure message so the log can be found.

Example:

```js
describe('PATCH /v1/tasks/:taskId', () => {
  beforeEach(() => resetAndSeed(db));

  it('returns 409 when the version is stale', async () => {
    const { accessToken } = await loginAs(app, alice);

    const res = await request(app)
      .patch(`/v1/tasks/${TASKS.taskUpcoming.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Changed', version: 1 });   // current version is 2

    expect(res.status, `requestId=${res.body?.error?.requestId}`).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});
```

---

## Known Flaky Areas

| Area | Why it can flake | Mitigation |
| --- | --- | --- |
| Neon cold start | First query after idle takes longer | Warm-up query in `beforeAll`; generous timeout (15 s) for the first test in a run |
| Rate-limit tests | Share in-memory counters across tests in one process | Reset the limiter in `beforeEach` for those files only |
| Date-dependent output | Real clock moves past fixture dates | Always pass `date=TEST_TODAY`; never call `new Date()` in assertions |
| Playwright timing | Optimistic animations | Wait for the network response, not a fixed sleep |
| Parallel E2E users | Shared email collisions | Unique email per test run |

**Pending-deletion behavior (M6):** the current API contract allows an existing access token to read `/me` until it expires, even though login is blocked. Confirm this decision. If the team prefers immediate lockout, the auth middleware should reject `deleted_at` users, and test M6 changes to expect `401`.