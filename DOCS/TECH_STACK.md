# Tech Stack: Personal Todo App (v1.0)

This document records the technologies used in v1.0, why each was chosen, and what is deliberately left out.

- **Language:** JavaScript (ES2022+) on both client and server
- **Architecture:** Single-page app + stateless REST API + PostgreSQL
- **Scope:** Email is out of scope for v1.0 (see [Out of Scope](#out-of-scope-for-v10))

---

## Table of Contents

- [Overview](#overview)
- [Stack at a Glance](#stack-at-a-glance)
- [Frontend](#frontend)
- [Backend](#backend)
- [Authentication](#authentication)
- [Database](#database)
- [Testing](#testing)
- [Tooling and Code Quality](#tooling-and-code-quality)
- [Observability](#observability)
- [Hosting and Deployment](#hosting-and-deployment)
- [Repository Layout](#repository-layout)
- [Out of Scope for v1.0](#out-of-scope-for-v10)
- [Decisions Pending Confirmation](#decisions-pending-confirmation)
- [Version Pinning Policy](#version-pinning-policy)

---

## Overview

```mermaid
flowchart LR
    subgraph Client
        UI[React SPA<br/>Vite · Router · TanStack Query]
    end
    subgraph Server
        API[Express 5 API<br/>Node.js 20 LTS]
    end
    subgraph Data
        DB[(Neon PostgreSQL 16)]
    end

    UI -- "HTTPS JSON<br/>Bearer access token<br/>+ refresh cookie" --> API
    API -- "Drizzle ORM<br/>pooled WebSocket" --> DB
```

---

## Stack at a Glance

| Layer | Technology | Version policy |
| --- | --- | --- |
| Runtime | Node.js 20 LTS (22 optional) | Latest LTS |
| Frontend framework | React 18 | 18.x |
| Frontend build | Vite | Latest stable |
| Frontend routing | React Router | Latest stable |
| Server state | TanStack Query | Latest stable |
| Forms | React Hook Form | Latest stable |
| Validation | Zod | Latest stable |
| Styling | Tailwind CSS | Latest stable |
| Accessible UI primitives | Radix UI | Latest stable |
| Backend framework | Express 5 | 5.x |
| Password hashing | bcrypt | Latest stable |
| Access tokens | jsonwebtoken | Latest stable |
| Cookies | cookie-parser | Latest stable |
| Security headers | helmet | Latest stable |
| CORS | cors | Latest stable |
| Rate limiting | express-rate-limit | Latest stable |
| Logging | pino + pino-http | Latest stable |
| Database | Neon (PostgreSQL 16) | Managed |
| ORM and migrations | Drizzle ORM + drizzle-kit | Latest stable |
| Database driver | @neondatabase/serverless | Latest stable |
| Unit and API tests | Vitest + Supertest | Latest stable |
| End-to-end tests | Playwright | Latest stable |
| Accessibility tests | axe-core (via Playwright) | Latest stable |
| Linting and formatting | ESLint + Prettier | Latest stable |
| Error tracking | Sentry | Latest stable |
| CI/CD | GitHub Actions | N/A |
| Frontend hosting | Vercel | N/A |
| API hosting | Render or Fly.io | N/A |

---

## Frontend

**React 18 with JavaScript, built with Vite.**

- **React 18** is stable and has a large ecosystem. React 19 can be adopted later without changing the architecture.
- **Vite** provides fast local development and a production build with code splitting.
- **React Router** handles client-side routes and protected-route guards.
- **TanStack Query** manages all server data: caching, background refetching, retries, and loading and error states. Components don't keep API data in local state.
- **React Hook Form + Zod** share the same validation schemas as the backend, so a password rule is written once.
- **Tailwind CSS** keeps styling consistent and avoids large stylesheets.
- **Radix UI** supplies accessible, unstyled primitives (dialogs, dropdowns, popovers) with keyboard and screen reader behavior built in. Styling is applied with Tailwind.

**Client-side token handling:** the access token lives in memory only, never in `localStorage`. On page load, the app calls `/v1/auth/refresh` once to obtain a new access token from the refresh cookie.

**Progressive Web App:** a web manifest and service worker can be added for installability. Offline support is out of scope.

---

## Backend

**Node.js 20 LTS with Express 5, written in JavaScript.**

- **Express 5** is the current major version. Errors thrown in async route handlers reach the error middleware automatically, so `try/catch` wrappers are not needed on every route.
- **Layered structure:** routes → controllers → services → repositories. Routes handle HTTP, services hold business rules, and repositories hold Drizzle queries.
- **Zod validation middleware** checks `body`, `params`, and `query` before a handler runs. Invalid requests return `400 VALIDATION_FAILED`.
- **Central error handler** converts known errors (`AppError`, validation, database constraint violations) into the standard error format in the API contract.
- **Stateless API:** no server-side session store. Authentication state is carried by the access token and the refresh token.

**Security middleware:**

| Package | Purpose |
| --- | --- |
| `helmet` | Sets security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy) |
| `cors` | Allows only the production frontend origin, with credentials enabled |
| `express-rate-limit` | Throttles login and registration attempts per IP |
| `cookie-parser` | Reads the refresh token cookie |

**Rate limiting store:** in-memory for a single API instance. Move to a shared store if the API runs on more than one instance.

---

## Authentication

Email and password authentication, implemented in the application (no third-party auth service).

| Concern | Choice |
| --- | --- |
| Password hashing | **bcrypt**, cost factor 12 |
| Password policy | Minimum 12 characters, maximum 72 bytes (bcrypt limit), checked against a list of common or breached passwords |
| Access token | **JWT** signed with HS256, 15-minute lifetime, claims `sub`, `iat`, `exp`, `iss`, `aud` |
| Refresh token | Random 256-bit opaque value; only its SHA-256 hash is stored in the database |
| Refresh storage | `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/v1/auth` |
| Refresh rotation | Each use issues a new token and revokes the old one in the same family |
| Reuse detection | Presenting a revoked token revokes the whole family |
| Logout | Revokes the current family and clears the cookie |
| Enumeration defense | Login and registration return generic messages for existing and unknown emails where possible |

**Why bcrypt over Argon2id:** bcrypt is widely deployed and has no native-build complications on most hosts. Its one practical limit is the 72-byte input truncation, which the password policy handles.

**Why JWT for access tokens:** the API is stateless, so any instance can verify a token without a database lookup. Access tokens are short-lived, which limits the damage from a leaked token. Revocation happens through refresh tokens, not access tokens.

**Secret management:** `JWT_SECRET` must be at least 32 random bytes, loaded from environment variables. The app refuses to start if it is missing or too short.

---

## Database

**Neon (serverless PostgreSQL 16), accessed with Drizzle ORM.**

- **Neon** provides managed PostgreSQL with branching (separate dev, staging, and production copies) and point-in-time restore.
- **Connection:** the application uses Neon's pooled host with `@neondatabase/serverless` over WebSocket. The WebSocket driver supports transactions, which registration, list deletion, and token rotation require.
- **Drizzle ORM** defines the schema in JavaScript and generates SQL migrations with **drizzle-kit**. Migrations are committed to the repository and applied through the deploy pipeline.
- **Migrations for production** use Neon's direct (non-pooled) host.

Full schema, indexes, and query patterns are documented in `docs/database.md`.

**Node 20 note:** the WebSocket driver needs the `ws` package on Node 20. It is built into Node 22 and later.

---

## Testing

| Level | Tool | What it covers |
| --- | --- | --- |
| Unit | Vitest | Service logic, token rotation, Zod schemas, utility functions |
| API (integration) | Vitest + Supertest | Every endpoint against a real Postgres (a Neon dev or test branch in CI) |
| End-to-end | Playwright | Register, log in, create and complete a task, export data, delete account |
| Accessibility | axe-core inside Playwright | Automated WCAG 2.2 AA checks on each main page |
| Security | Supertest + `npm audit` | Cross-user access returns 404, rate limits trigger, dependency vulnerabilities |

**Coverage target:** 80% for service-layer code. Measured with Vitest's coverage report and enforced in CI.

**Test database:** each CI run creates a fresh Neon branch from `staging`, runs migrations, runs tests, and deletes the branch afterwards.

---

## Tooling and Code Quality

- **ESLint** with the recommended rules, plus `eslint-plugin-react` and `eslint-plugin-jsx-a11y` for the frontend.
- **Prettier** for formatting, enforced in CI.
- **EditorConfig** for consistent indentation and line endings.
- **JSDoc** on exported service functions and shared schemas, for editor hints in a JavaScript codebase.
- **Git hooks** (Husky + lint-staged) run lint and format on staged files before commit.
- **Dependency updates:** Dependabot or Renovate opens weekly update pull requests.

---

## Observability

| Concern | Tool |
| --- | --- |
| Structured logs | `pino` with a request ID on every line (via `pino-http`) |
| Error tracking | Sentry (frontend and backend), with source maps uploaded in CI |
| Uptime and health | Uptime monitor on `GET /health/ready` |
| Database performance | `pg_stat_statements` on Neon, reviewed weekly |

**Health endpoints**

- `GET /health/live` returns 200 while the process runs.
- `GET /health/ready` runs `select 1` through the connection pool and returns 200 or 503.

**Logging rules:** never log passwords, tokens, cookies, or full request bodies. Redact the `Authorization` header and the refresh cookie.

---

## Hosting and Deployment

| Component | Host | Notes |
| --- | --- | --- |
| Frontend | Vercel | Static build from Vite. Preview deployments per pull request. |
| API | Render or Fly.io | Docker image or native Node runtime. Health checks configured. |
| Database | Neon | Branches for production, staging, and previews |
| Secrets | Host secret stores and GitHub Actions secrets | Never committed |

**Environments**

| Environment | Frontend | API | Database branch |
| --- | --- | --- | --- |
| Local | Vite dev server | `node --watch` | Developer's Neon branch |
| Preview | Vercel preview per PR | Render or Fly.io preview | Neon preview branch |
| Staging | Vercel staging | Render or Fly.io staging | `staging` |
| Production | Vercel production | Render or Fly.io production | `main` |

**Pipeline (GitHub Actions)**

1. On every pull request: lint, format check, unit and API tests, accessibility tests, dependency audit.
2. On merge to `main`: build, run E2E tests against staging, deploy to production after approval.
3. Migrations run before the new API version receives traffic.

---

## Repository Layout

```
todo-app/
├── apps/
│   ├── web/                 # React + Vite frontend (JavaScript)
│   └── api/                 # Express 5 backend (JavaScript)
├── packages/
│   └── shared/              # Zod schemas shared by web and api
├── e2e/                     # Playwright tests
├── docs/
│   ├── database.md
│   ├── TECH_STACK.md
│   ├── adr/                 # Architecture decision records
│   └── runbooks/
├── .github/workflows/
├── .env.example
├── docker-compose.yml       # optional local Postgres, if not using Neon for dev
└── package.json             # npm workspaces root
```

The `shared` package is what keeps frontend and backend validation in sync. Both import the same Zod schemas.

---

## Out of Scope for v1.0

These are intentionally excluded. Each has a planned path.

| Feature | Reason | Planned path |
| --- | --- | --- |
| Email (verification, password reset, notices) | Will be handled by a message-queue notification system | Resend as provider, consumed from the queue |
| Password reset | Depends on email | Added with the notification system |
| TypeScript | Faster start for v1.0 | Possible later; Zod and Drizzle support it |
| Redis | Not needed for one API instance | Shared rate-limit store when scaling out |
| Offline support | Adds sync complexity | Service worker and local sync in a later version |
| Expense tracker | Planned for v2 | Separate module reusing auth and users |

---

## Decisions Pending Confirmation

These are recommended defaults. Each needs your sign-off before the project doc is updated.

| # | Decision | Recommendation | Alternative |
| --- | --- | --- | --- |
| 1 | Express version | Express 5 | Express 4 |
| 2 | Rate-limit store | In-memory, single instance | Redis or Postgres when scaling out |
| 3 | Forgotten passwords (no email) | Account is lost; warn users at sign-up | Recovery code shown once at registration |

---

## Version Pinning Policy

- Commit `package-lock.json` to the repository.
- Pin major versions in `package.json` (for example, `"express": "^5.0.0"`).
- Review and merge dependency updates weekly through Dependabot or Renovate.
- Run `npm audit` in CI. Block merges on high or critical vulnerabilities.
