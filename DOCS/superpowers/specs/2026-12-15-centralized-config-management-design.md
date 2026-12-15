# Centralized Configuration Management — Design

> **Status:** Implemented 2026-12-16 — Tasks 1–8 of the plan completed (`a0eda77..7722eeb`); legacy `env.js` shim deleted, all consumers migrated. The sections below are the pre-implementation design as approved; deviations are recorded in the plan/commit history, not rewritten here.

**Goal:** One validated, environment-aware configuration source for the Todo Application backend: app config and database config are separate, dev/test/production load separate files, every missing or invalid value fails fast at startup with a meaningful per-variable message, and no code path silently falls back to an insecure default.

**Tech:** Node.js ESM, Express 5, Zod 4.6.7 (already a dependency), dotenv (already a dependency), pg / @neondatabase/serverless, Drizzle ORM, Vitest + Supertest (already set up).

## Current state (recon, 2026-12-15)

- [server/src/config/env.js](server/src/config/env.js) loads `./.env` unconditionally, validates only `JWT_SECRET` + `DATABASE_URL` (skipped entirely when `NODE_ENV=test`), and exports a flat `config` object (`JWT_SECRET`, `DATABASE_URL`, `NODE_ENV`, `WITH_TIMEZONE`, `ALLOWED_ORIGINS` defaulting to `http://localhost:5173`).
- [server/src/db/index.js](server/src/db/index.js) duplicates dotenv loading (`.env.test` in test, `.env` otherwise) and re-checks `DATABASE_URL` with its own `process.exit(1)`. Test mode uses `pg` Pool + `drizzle-orm/node-postgres`; dev/prod use Neon WebSocket pool + `drizzle-orm/neon-serverless`. Neon support is preserved as-is.
- [server/src/server.js](server/src/server.js) reads `process.env.PORT` and `process.env.NODE_ENV` directly, checks `config.JWT_SECRET` again with `process.exit(1)`, disables rate limiting + `app.listen` in test, and hardcodes CORS origin `http://localhost:5173` instead of using `config.ALLOWED_ORIGINS`.
- Silent insecure fallbacks: `config.JWT_SECRET || "secret"` in [server/src/features/users/userService.js](server/src/features/users/userService.js) (line 123) and [server/src/middleware/auth.js](server/src/middleware/auth.js) (line 23).
- `config` consumers: `JWT_SECRET` in `registerUser.js`, `loginUser.js`, `userService.js`, `userController.js` (refresh), `auth.js`; `NODE_ENV` in `userRoutes.js` (rate limiter bypass in test); `ALLOWED_ORIGINS` in `auth.js` (origin check, comma-split).
- Files: `server/.env` (keys: `DATABASE_URL`, `JWT_SECRET`), `server/.env.test` (`NODE_ENV`, `PORT`, `JWT_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`), root `.gitignore` already ignores `.env` and `.env.*` except `.env.example`. `server/drizzle.config.js` reads `DATABASE_URL_DIRECT || DATABASE_URL` from `process.env` (drizzle-kit loads `.env` itself). Root `Dockerfile` is a placeholder (fortune); `docker-compose.yml` defines only the test Postgres (`todo-postgres`, host port 5433, db `todo_test`).
- [server/vitest.setup.js](server/vitest.setup.js) hand-sets all five env vars before imports; [server/vitest.config.js](server/vitest.config.js) excludes `src/config/**` from coverage.

## Approach — Option A: centralized validated config, app vs DB split

### Module layout (all under `server/src/config/`)

| File | Responsibility |
|---|---|
| `loadEnv.js` | Resolves `NODE_ENV` (from real env, default `development`), loads `.env.<NODE_ENV>` then `.env` fallback with dotenv `override: false` so real environment variables always win. Returns `{ nodeEnv, envFileLoaded }`. Pure and injectable (accepts an env object + file paths) so it is unit-testable without touching the real filesystem/env. |
| `appConfig.js` | Zod schema + `parseAppConfig(env)` for app-scoped settings. |
| `dbConfig.js` | Zod schema + `parseDbConfig(env)` for database-scoped settings. |
| `index.js` | Composition entry: calls `loadEnv`, parses both configs, aggregates **all** issues, and either returns a frozen `{ app, db, nodeEnv }` object or throws one `ConfigError` listing every problem. This is the only module app code imports. |
| `errors.js` | `ConfigError` (extends `Error`, carries `issues: [{ variable, message, code }]`). |
| `env.js` | Replaced: becomes a thin re-export of `index.js` default so existing `import config from "../../config/env.js"` keeps working during migration; deleted at the end of the refactor. |

### Schemas

**App config** (`parseAppConfig`):
- `NODE_ENV`: enum `development | test | production`, default `development`. An unknown value is an error naming the allowed values.
- `PORT`: coerced number, integer 1–65535, default `3000`.
- `JWT_SECRET`: required, non-empty. Production strength rule (superRefine): minimum 32 characters and not equal to any known weak/test secret.
- `ALLOWED_ORIGINS`: comma-separated list of URLs, normalized to a trimmed string array. Required in production; defaults to `http://localhost:5173` in development/test.
- `WITH_TIMEZONE`: boolean, default `true` (existing constant preserved).

Derived, not from env: `isTest`, `isProduction`, `enableRateLimit`, `startServer` booleans computed from `NODE_ENV` so consumers stop reading `process.env.NODE_ENV` directly.

**DB config** (`parseDbConfig`):
- `DATABASE_URL`: required, valid `postgres://`/`postgresql://` URL.
- `DATABASE_URL_DIRECT`: optional valid URL; defaults to `DATABASE_URL` (for drizzle-kit/migrations).
- `DB_POOL_MAX`: integer ≥ 1, default `10` (matches current hardcoded pools).
- `DB_IDLE_TIMEOUT_MS`: integer ≥ 0, default `10000` (matches current).
- Derived: `driver` — `"pg"` when `NODE_ENV=test`, `"neon"` otherwise (current behavior preserved).
- Test safety rule (superRefine): when `NODE_ENV=test`, the database name parsed from `DATABASE_URL` must be `todo_test`; anything else is a hard error. This prevents integration tests from ever targeting a dev/prod database.

Unknown env vars are ignored (no `.strict()`), so deployment-injected variables never break startup.

### Error format

Validation never stops at the first problem. `ConfigError` renders one message block listing every issue with the variable name, what is wrong, and a fix hint, e.g.:

```
Configuration is invalid (3 problems):
  - JWT_SECRET: is required — set JWT_SECRET in server/.env.production (see .env.example)
  - PORT: "abc" is not a number — use an integer between 1 and 65535
  - DATABASE_URL (test): database must be "todo_test" but is "todo_prod" — point .env.test at the Docker test database
```

Startup (`server.js`) catches `ConfigError`, prints the block to stderr, and exits with code 1 **before** creating the Express app, opening a DB pool, or calling `app.listen`. Validation runs in every environment including test (no more silent skip) — test values come from `.env.test` via the loader, so existing integration tests keep passing.

### Environment file resolution

1. `NODE_ENV` from the real process environment (default `development`).
2. Load `server/.env.<NODE_ENV>` via dotenv with `override: false` (real env still wins — Docker/CI/production injection keeps working).
3. If that file does not exist, load `server/.env` as fallback and record it; dev therefore keeps working with today's single `.env` during migration.
4. In test, Vitest setup sets `NODE_ENV=test` before importing app code, so `.env.test` is the file loaded; `vitest.setup.js` then only sets `NODE_ENV` (plus `JWT_SECRET`/`DATABASE_URL` test values directly, which still win via `override: false`) — the hand-set list shrinks, and the loader is the single dotenv entry point (db/index.js no longer calls dotenv itself).

New files: `server/.env.example` (committed, documents every variable with safe placeholder values per environment) and `server/.env.development` / `server/.env.production` (gitignored, created from the example; not committed). Root `.gitignore` already covers `.env.*` with the `!.env.example` exception — verified during recon.

### Consumer changes

- [server/src/db/index.js](server/src/db/index.js): imports DB config from `src/config/index.js`; uses `dbConfig.url`, `driver`, `poolMax`, `idleTimeoutMs`; removes its own dotenv + `DATABASE_URL` checks + `process.exit`.
- [server/src/server.js](server/src/server.js): imports app config; CORS origin from `appConfig.allowedOrigins` (array) instead of hardcoded string; `PORT`, rate-limit gate, and listen gate from derived app flags; removes duplicate `JWT_SECRET` exit check (config layer owns it).
- [server/src/middleware/auth.js](server/src/middleware/auth.js) and [server/src/features/users/userService.js](server/src/features/users/userService.js): delete `|| "secret"` fallbacks — `config.JWT_SECRET` is guaranteed present by validation.
- `userRoutes.js` rate-limiter bypass: reads derived `isTest` flag instead of comparing `NODE_ENV`.
- All other `config.JWT_SECRET` call sites (`registerUser`, `loginUser`, `userController` refresh) keep working through the compatibility re-export, then move to the new import in the same refactor.
- `server/drizzle.config.js`: unchanged behavior (drizzle-kit reads `.env` itself; `DATABASE_URL_DIRECT` fallback already present). Documented in `.env.example`.

### Testing

- Unit tests for `loadEnv` (injected env/files): env-file precedence, fallback to `.env`, real-env-wins.
- Unit tests for `parseAppConfig` / `parseDbConfig`: missing required, bad port, bad URL, unknown `NODE_ENV`, weak production `JWT_SECRET`, test DB name guard, defaults, `ALLOWED_ORIGINS` parsing.
- Unit test for `index.js` composition: multiple simultaneous problems produce one `ConfigError` listing all of them; valid env returns frozen config.
- Regression: existing unit suite (87 tests) + all 25 auth integration tests must still pass via `npm run test:integration`.

## Non-goals

- No change to Neon hosting, Docker test Postgres, auth flows, or API behavior.
- No config server / secrets manager; env files + injected variables only.
- No new runtime dependency (Zod and dotenv are already present).

## Review focus (known failure modes to pin with tests)

- `NODE_ENV` misspelled (e.g. `prod`) must error, not silently fall through to development defaults.
- Test run accidentally pointed at a non-`todo_test` DB must hard-fail.
- Production started with the test/weak `JWT_SECRET` must hard-fail.
- Missing `DATABASE_URL` in production must fail before any pool is created — never fall back to `"secret"`-style defaults anywhere.
