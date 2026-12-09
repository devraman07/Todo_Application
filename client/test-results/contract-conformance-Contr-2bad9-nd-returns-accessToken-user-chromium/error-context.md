# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: contract-conformance.test.js >> Contract Conformance - All Endpoints >> POST /v1/auth/register - creates user and returns accessToken + user
- Location: tests\e2e\contract-conformance.test.js:57:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 201
Received: 409
```

# Test source

```ts
  1   | /**
  2   |  * Contract Conformance Tests
  3   |  * Step 3: Smoke test every frontend-used endpoint against the real backend
  4   |  * Verifies reachability, expected response shapes, and basic auth flow
  5   |  */
  6   | 
  7   | import { test, expect } from '@playwright/test';
  8   | 
  9   | const API_URL = process.env.VITE_API_URL || 'http://localhost:3000';
  10  | 
  11  | test.describe.serial('Contract Conformance - All Endpoints', () => {
  12  |   // Shared state across all tests
  13  |   let authUser = {
  14  |     email: `auth-${Date.now()}@example.com`,
  15  |     password: 'correct-horse-battery-9',
  16  |     accessToken: null,
  17  |     userId: null,
  18  |   };
  19  | 
  20  |   let taskUser = {
  21  |     email: `tasks-${Date.now()}@example.com`,
  22  |     password: 'correct-horse-battery-9',
  23  |     accessToken: null,
  24  |     listId: null,
  25  |     taskId: null,
  26  |   };
  27  | 
  28  |   let listUser = {
  29  |     email: `lists-${Date.now()}@example.com`,
  30  |     password: 'correct-horse-battery-9',
  31  |     accessToken: null,
  32  |     listId: null,
  33  |   };
  34  | 
  35  |   let accountUser = {
  36  |     email: `account-${Date.now()}@example.com`,
  37  |     password: 'correct-horse-battery-9',
  38  |     accessToken: null,
  39  |   };
  40  | 
  41  |   // ===== AUTH ENDPOINTS =====
  42  | 
  43  |   test.beforeEach(async ({ request }) => {
  44  |     // Register and login before each auth test to set up refresh cookie
  45  |     await request.post(`${API_URL}/v1/auth/register`, {
  46  |       data: { email: authUser.email, password: authUser.password, displayName: 'Auth Test User' },
  47  |     });
  48  | 
  49  |     const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
  50  |       data: { email: authUser.email, password: authUser.password },
  51  |     });
  52  | 
  53  |     const loginData = await loginResponse.json();
  54  |     authUser.accessToken = loginData.accessToken;
  55  |   });
  56  | 
  57  |   test('POST /v1/auth/register - creates user and returns accessToken + user', async ({ request }) => {
  58  |     console.log('DEBUG register: authUser before =', JSON.stringify(authUser));
  59  |     const response = await request.post(`${API_URL}/v1/auth/register`, {
  60  |       data: {
  61  |         email: authUser.email,
  62  |         password: authUser.password,
  63  |         displayName: 'Auth Test User',
  64  |       },
  65  |     });
  66  | 
  67  |     console.log('DEBUG register: response status =', response.status());
> 68  |     expect(response.status()).toBe(201);
      |                               ^ Error: expect(received).toBe(expected) // Object.is equality
  69  |     const data = await response.json();
  70  |     console.log('DEBUG register: data =', JSON.stringify(data));
  71  |     expect(data.accessToken).toBeDefined();
  72  |     expect(data.expiresIn).toBe(900);
  73  |     expect(data.user).toMatchObject({
  74  |       id: expect.any(String),
  75  |       email: authUser.email,
  76  |       displayName: 'Auth Test User',
  77  |       createdAt: expect.any(String),
  78  |       deletionScheduledAt: null,
  79  |     });
  80  |     const headers = response.headers();
  81  |     expect(headers['set-cookie']).toBeDefined();
  82  | 
  83  |     authUser.accessToken = data.accessToken;
  84  |     authUser.userId = data.user.id;
  85  |     console.log('DEBUG register: authUser after =', JSON.stringify(authUser));
  86  |   });
  87  | 
  88  |   test('POST /v1/auth/login - returns accessToken + user + deletionCancelled', async ({ request }) => {
  89  |     console.log('DEBUG login: authUser before =', JSON.stringify(authUser));
  90  |     const response = await request.post(`${API_URL}/v1/auth/login`, {
  91  |       data: {
  92  |         email: authUser.email,
  93  |         password: authUser.password,
  94  |       },
  95  |     });
  96  | 
  97  |     console.log('DEBUG login: response status =', response.status());
  98  |     expect(response.status()).toBe(200);
  99  |     const data = await response.json();
  100 |     console.log('DEBUG login: data =', JSON.stringify(data));
  101 |     expect(data.accessToken).toBeDefined();
  102 |     expect(data.expiresIn).toBe(900);
  103 |     expect(data.deletionCancelled).toBe(false);
  104 |     expect(data.user).toMatchObject({
  105 |       id: authUser.userId,
  106 |       email: authUser.email,
  107 |       displayName: 'Auth Test User',
  108 |       createdAt: expect.any(String),
  109 |       deletionScheduledAt: null,
  110 |     });
  111 |     const headers = response.headers();
  112 |     expect(headers['set-cookie']).toBeDefined();
  113 | 
  114 |     authUser.accessToken = data.accessToken;
  115 |     console.log('DEBUG login: authUser after =', JSON.stringify(authUser));
  116 |   });
  117 | 
  118 |   test('GET /v1/auth/me - returns user with auth header', async ({ request }) => {
  119 |     console.log('DEBUG me: authUser before =', JSON.stringify(authUser));
  120 |     const response = await request.get(`${API_URL}/v1/auth/me`, {
  121 |       headers: {
  122 |         Authorization: `Bearer ${authUser.accessToken}`,
  123 |       },
  124 |     });
  125 | 
  126 |     console.log('DEBUG me: response status =', response.status());
  127 |     const data = await response.json();
  128 |     console.log('DEBUG me: data =', JSON.stringify(data));
  129 | 
  130 |     expect(response.status()).toBe(200);
  131 |     expect(data.user).toMatchObject({
  132 |       id: authUser.userId,
  133 |       email: authUser.email,
  134 |       displayName: 'Auth Test User',
  135 |       createdAt: expect.any(String),
  136 |       deletionScheduledAt: null,
  137 |     });
  138 |   });
  139 | 
  140 |   test('POST /v1/auth/refresh - returns new accessToken', async ({ request }) => {
  141 |     // Refresh uses cookie auth
  142 |     const response = await request.post(`${API_URL}/v1/auth/refresh`);
  143 | 
  144 |     expect(response.status()).toBe(200);
  145 |     const data = await response.json();
  146 |     expect(data.accessToken).toBeDefined();
  147 |     expect(data.expiresIn).toBe(900);
  148 |     expect(data.user).toMatchObject({
  149 |       id: authUser.userId,
  150 |       email: authUser.email,
  151 |       displayName: 'Auth Test User',
  152 |     });
  153 | 
  154 |     authUser.accessToken = data.accessToken;
  155 |   });
  156 | 
  157 |   test('POST /v1/auth/logout - clears cookie', async ({ request }) => {
  158 |     const response = await request.post(`${API_URL}/v1/auth/logout`);
  159 | 
  160 |     expect(response.status()).toBe(204);
  161 |     const headers = response.headers();
  162 |     const setCookie = headers['set-cookie'];
  163 |     expect(setCookie).toContain('refresh_token=');
  164 |     // Accept either Max-Age=0 or Expires in the past
  165 |     expect(setCookie).toMatch(/Max-Age=0|Expires=.*1970/);
  166 |   });
  167 | 
  168 |   // ===== TASK ENDPOINTS =====
```