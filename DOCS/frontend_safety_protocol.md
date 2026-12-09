# Frontend Safety Protocol Classification

Generated: 2026-11-30
Revised: 2026-12-09 (lists removed; every task has a category)

This document classifies every frontend change needed as **SAFE** (can be done freely, won't break existing behavior) or **RISKY** (touches auth, tokens, caching, or shared state - requires careful review and testing).

---

## SAFE Changes (Green Light)

These changes add new files or extend functionality without modifying existing behavior. They can be implemented in any order.

### New Files - Infrastructure

| File | Reason |
|------|--------|
| `src/lib/api-client.js` | New file - core fetch wrapper, no existing code to break |
| `src/lib/query-keys.js` | New file - TanStack Query key factory |
| `src/lib/api-error.js` | New file - ApiError class definition |
| `src/features/auth/api.js` | New file - auth request functions |
| `src/features/tasks/api.js` | New file - task request functions |
| `src/features/account/api.js` | New file - account request functions |
| `src/features/auth/schemas.js` | New file - Zod validation schemas |
| `src/features/tasks/schemas.js` | New file - Zod validation schemas |
| `src/features/tasks/categories.js` | New file - the six category values used by the form, filters, and sidebar |
| `src/features/account/schemas.js` | New file - Zod validation schemas |
| `src/components/ui/Toast.jsx` | New file - toast notification component |
| `src/components/ui/ToastContainer.jsx` | New file - toast container |
| `src/components/ui/LoadingSpinner.jsx` | New file - loading indicator |
| `src/components/ui/ConfirmDialog.jsx` | New file - confirmation dialog |
| `src/components/ui/ChangedElsewhereDialog.jsx` | New file - conflict dialog |
| `src/hooks/useAuth.js` | New file - auth state hook |
| `src/hooks/useApi.js` | New file - hook wrapper for api-client |
| `src/hooks/useInfiniteTasks.js` | New file - infinite query hook for tasks |
| `src/context/AuthContext.jsx` | New file - auth provider context |
| `src/utils/date.js` | New file - date formatting utilities |
| `src/utils/idempotency.js` | New file - idempotency key generation |

### New Pages - Routing

| File | Reason |
|------|--------|
| `src/pages/RegisterPage.jsx` | New page - no existing route |
| `src/pages/LoginPage.jsx` | New page - no existing route |
| `src/pages/TodayPage.jsx` | New page - no existing route |
| `src/pages/UpcomingPage.jsx` | New page - no existing route |
| `src/pages/OverduePage.jsx` | New page - no existing route |
| `src/pages/CategoryPage.jsx` | New page - `/categories/:category`, one page for all six categories |
| `src/pages/CompletedPage.jsx` | New page - no existing route |
| `src/pages/SearchPage.jsx` | New page - no existing route |
| `src/pages/SettingsPage.jsx` | New page - no existing route |
| `src/pages/NotFoundPage.jsx` | New page - no existing route |
| `src/components/Layout.jsx` | New component - app shell |
| `src/components/Sidebar.jsx` | New component - navigation |
| `src/components/Header.jsx` | New component - top bar |

### Configuration

| File | Reason |
|------|--------|
| `vite.config.js` (additions) | Add React Router, proxy config - additive only |
| `eslint.config.js` (additions) | Add React Hooks rules - additive only |
| `package.json` (additions) | Add dependencies - additive only |

---

## RISKY Changes (Yellow/Red Light)

These changes touch authentication, token storage, global state, or shared behavior. They require:
- Careful review of the contract specification
- Testing with the actual backend
- Consideration of cross-tab behavior
- Verification of error handling flows

### Authentication & Token Management (RED - Highest Risk)

| Change | Risk | Mitigation |
|--------|------|------------|
| Access token storage in module variable (`api-client.js`) | Token leakage if logged, XSS exposure | Never log token, keep in memory only |
| Proactive refresh timer (60s before expiry) | Timer drift, multiple timers, race conditions | Single timer, cleared on logout, verified with 401 retry |
| 401 → refresh → retry logic | Infinite loops, concurrent refresh races | Single in-flight refresh, max 1 retry, clear on 2nd 401 |
| Refresh cookie handling (`credentials: 'include'`) | CORS issues, cookie not sent | Verify Vite proxy config, test cross-origin |
| Cross-tab logout via BroadcastChannel | Channel not supported, race conditions | Fallback to storage event, test in multiple tabs |
| Logout clearing all caches + token | Accidental logout, incomplete cleanup | Atomic cleanup, verify queryClient.clear() |

### TanStack Query Configuration (YELLOW)

| Change | Risk | Mitigation |
|--------|------|------------|
| QueryClient creation and provider | Wrong stale times, over-fetching | Match contract exactly: auth.me 5min, tasks.summary 30s, tasks 30s |
| `onError` global handler (Sentry) | Sending expected errors to Sentry | Filter by code: only INTERNAL_ERROR, UNKNOWN_ERROR, NETWORK_ERROR |
| Retry policies | Retrying non-idempotent mutations | 0 retries for mutations except register/complete/reopen |
| Cache invalidation | Over-invalidating (performance) or under-invalidating (stale data) | Follow invalidation matrix exactly, test each mutation |

### Form Handling & Validation (YELLOW)

| Change | Risk | Mitigation |
|--------|------|------------|
| React Hook Form + Zod integration | Schema drift from backend | Use shared schemas, test against actual API responses |
| Client-side validation before submit | False positives/negatives vs server | Mirror server rules exactly, server is source of truth |
| Idempotency key generation per form open | Key reuse on retry, duplicate prevention | Generate on form mount, not on submit; include in createTask |

### Optimistic Updates (RED - High Risk)

| Change | Risk | Mitigation |
|--------|------|------------|
| Complete/reopen optimistic update | UI flicker, wrong state on error | Snapshot caches, restore on error, replace with server response on success |
| Delete optimistic update | Task reappears incorrectly | Same pattern, test network failure scenarios |
| Version handling on update | Version mismatch (409) not handled | Always send last known version, show "changed elsewhere" dialog |

### Routing & Navigation (YELLOW)

| Change | Risk | Mitigation |
|--------|------|------------|
| Protected routes with auth check | Redirect loops, flash of protected content | Check auth before render, show loader during refresh |
| App start: refresh → me before protected routes | Slow startup, failed refresh handling | Full-page loader, clear redirect on 401 after refresh |
| Navigation after mutations | Stale data shown | Invalidate correct queries, wait for settled |

### Error Handling UI (YELLOW)

| Change | Risk | Mitigation |
|--------|------|------------|
| Toast system with code-to-UI mapping | Wrong message for error code | Test each error code path, match contract table exactly |
| Form field error mapping (VALIDATION_FAILED) | Missing fields, wrong field names | Map `details[].field` to form fields precisely |
| "Changed elsewhere" dialog (CONFLICT on update) | Dialog not shown, data loss | Test concurrent edit scenario |

---

## Implementation Order (Respecting Dependencies)

### Phase 1: Foundation (All SAFE)
1. Install dependencies: `react-router-dom`, `@tanstack/react-query`, `zod`, `@hookform/resolvers`, `react-hook-form`, `lucide-react` (icons), `date-fns`
2. Create `api-client.js`, `query-keys.js`, `api-error.js`
3. Create `AuthContext`, `useAuth` hook
4. Set up `QueryClientProvider` in `main.jsx`
5. Add React Router with routes (all pages as stubs)
6. Create `Layout`, `Sidebar`, `Header` components

### Phase 2: Auth Flow (RISKY - do together)
1. Implement `features/auth/api.js` with all 5 functions
2. Implement `features/auth/schemas.js`
3. Build `RegisterPage` and `LoginPage` with forms
4. Implement token storage, refresh timer, 401 retry
5. Implement logout with cross-tab broadcast
6. Test full auth flow against backend

### Phase 3: Tasks API and Categories (SAFE)
1. Implement `features/tasks/api.js` (including `fetchTaskSummary`) and `features/tasks/schemas.js` (SAFE)
2. Implement `features/tasks/categories.js` and the category route `/categories/:category` (SAFE)
3. Build sidebar category section with open counts from `fetchTaskSummary` (SAFE)

### Phase 4: Task UI (SAFE → RISKY)
1. Build task list with infinite scroll and category display (SAFE)
2. Implement create task with category selector and idempotency key (RISKY - header)
3. Implement update with category change and version handling (RISKY - 409 dialog, summary invalidation)
5. Implement complete/reopen/delete with optimistic updates (RED - highest risk)

### Phase 5: Account (SAFE)
1. Implement `features/account/api.js` + schemas
2. Build SettingsPage with export button and delete account form

### Phase 6: Polish (SAFE)
1. Toast system, error handling UI
2. Accessibility (ARIA, focus, reduced motion)
3. Performance (React.memo, code splitting, virtualization if needed)

---

## Testing Checklist for RISKY Items

Before marking any RISKY item complete, verify:

- [ ] **Auth**: Login → refresh → me works; 401 on expired token triggers refresh → retry; logout clears all tabs
- [ ] **Tokens**: Access token never in localStorage/cookies; refresh cookie HttpOnly
- [ ] **401 retry**: Second 401 after refresh redirects to login
- [ ] **Optimistic**: Complete task → immediate UI update → server confirms → version updated; network failure → rollback
- [ ] **Version conflict**: Two tabs edit same task → second gets "changed elsewhere" dialog
- [ ] **Idempotency**: Double-click create → one task created
- [ ] **Invalidation**: Create task → tasks.summary refetches (sidebar counts update); change a task's category → old and new category counts both update
- [ ] **Cross-tab**: Logout in tab A → tab B redirects to login
- [ ] **Offline**: NETWORK_ERROR shows offline banner; mutations not retried