2.1 Functional Requirements
ID	Requirement
FR-01	A user can register with email and password, verifying the email address.
FR-02	A user can log in, log out, and reset a forgotten password via an emailed link.
FR-03	A user can create, view, edit, and delete their own tasks.
FR-04	A user can mark a task complete or incomplete. Completion time is recorded.
FR-05	A user can create, rename, and delete lists. Deleting a list moves its tasks to "Inbox" (not deleted).
FR-06	Tasks can be filtered by list, status, and due-date bucket, and searched by title.
FR-07	A user can export all their data as JSON and delete their account permanently.
FR-08	A user sees only their own data. Any attempt to access another user's data returns "not found."
2.2 Non-Functional Requirements

Performance

API p95 latency under 300 ms for CRUD endpoints under normal load.
First contentful paint under 1.5 s on a mid-range phone over 4G. Lighthouse performance score of 90+.
List endpoints are cursor-paginated (default 50, max 100 items per page).
Target capacity for v1.0: 10,000 registered users, 1,000 daily active, and 50 requests per second at peak.

Security

All traffic over HTTPS only, with HSTS enabled.
Passwords hashed with Argon2id. Minimum 12 characters, checked against breached-password lists.
Short-lived access tokens and rotating refresh tokens (see Section 7).
Rate limiting on auth endpoints (for example, 5 login attempts per minute per IP and per account).
Input validation on every endpoint using schemas. Parameterized queries only (ORM).
Security headers (CSP, X-Content-Type-Options, Referrer-Policy). Dependency scanning in CI.
Compliance with OWASP ASVS Level 2 as the baseline.
Personal data encrypted at rest (managed database encryption) and in transit.

Reliability

99.5% monthly uptime target for v1.0 (about 3.6 hours of downtime allowed per month).
Daily automated database backups with point-in-time recovery, and a tested restore procedure.
Graceful degradation: the UI shows a clear error and retry option instead of breaking.
Writes are idempotent where practical, using an Idempotency-Key header on create requests, so retries don't create duplicates.
Health check endpoints (/health/live, /health/ready) for the hosting platform.

Accessibility

WCAG 2.2 Level AA compliance.
Full keyboard navigation, visible focus indicators, and logical tab order.
Semantic HTML and ARIA labels; screen reader announcements for status changes (for example, "Task completed").
Color contrast of at least 4.5:1 for text. Priority is never shown by color alone.
Respects prefers-reduced-motion and supports browser text zoom up to 200%.
Automated checks (axe) in CI, plus manual screen reader testing before each release.

Maintainability

javascript across frontend and backend, with strict mode enabled.
Modular monolith: code is organized by feature module (auth, tasks, lists), so the expense module can be added without restructuring.
Linting and formatting (ESLint, Prettier) enforced in CI.
Test coverage target: 80% for service/business logic, plus integration tests for every API endpoint and E2E tests for critical flows.
Architecture decision records (ADRs) for significant choices.
Trunk-based development with CI/CD: every merge runs tests and deploys to staging automatically.
Structured JSON logs with request IDs, and error tracking (Sentry).