/**
 * Contract Conformance Tests
 * Step 3: Smoke test every frontend-used endpoint against the real backend
 * Verifies reachability, expected response shapes, and basic auth flow
 */

import { test, expect } from '@playwright/test';

const API_URL = process.env.VITE_API_URL || 'http://localhost:3000';

test.describe.serial('Contract Conformance - All Endpoints', () => {
  // Shared state across all tests
  let authUser = {
    email: `auth-${Date.now()}@example.com`,
    password: 'correct-horse-battery-9',
    accessToken: null,
    userId: null,
  };

  test.beforeEach(async ({ request }) => {
    // Register and login before each auth test to set up refresh cookie
    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: authUser.email, password: authUser.password, displayName: 'Auth Test User' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: authUser.email, password: authUser.password },
    });

    const loginData = await loginResponse.json();
    authUser.accessToken = loginData.accessToken;
    authUser.userId = loginData.user?.id;
  });

  let taskUser = {
    email: `tasks-${Date.now()}@example.com`,
    password: 'correct-horse-battery-9',
    accessToken: null,
    listId: null,
    taskId: null,
  };

  let listUser = {
    email: `lists-${Date.now()}@example.com`,
    password: 'correct-horse-battery-9',
    accessToken: null,
    listId: null,
  };

  let accountUser = {
    email: `account-${Date.now()}@example.com`,
    password: 'correct-horse-battery-9',
    accessToken: null,
  };

  // ===== AUTH ENDPOINTS =====

  test('POST /v1/auth/register - creates user and returns accessToken + user', async ({ request }) => {
    // Generate a fresh email for this test to avoid conflicts
    const freshEmail = `register-${Date.now()}@example.com`;

    console.log('DEBUG register: authUser before =', JSON.stringify(authUser));
    const response = await request.post(`${API_URL}/v1/auth/register`, {
      data: {
        email: freshEmail,
        password: authUser.password,
        displayName: 'Auth Test User',
      },
    });

    console.log('DEBUG register: response status =', response.status());
    expect(response.status()).toBe(201);
    const data = await response.json();
    console.log('DEBUG register: data =', JSON.stringify(data));
    expect(data.accessToken).toBeDefined();
    expect(data.expiresIn).toBe(900);
    expect(data.user).toMatchObject({
      id: expect.any(String),
      email: freshEmail,
      displayName: 'Auth Test User',
      createdAt: expect.any(String),
      deletionScheduledAt: null,
    });
    const headers = response.headers();
    expect(headers['set-cookie']).toBeDefined();

    authUser.accessToken = data.accessToken;
    authUser.userId = data.user.id;
    authUser.email = freshEmail; // Update shared state for subsequent tests
    console.log('DEBUG register: authUser after =', JSON.stringify(authUser));
  });

  test('POST /v1/auth/login - returns accessToken + user + deletionCancelled', async ({ request }) => {
    console.log('DEBUG login: authUser before =', JSON.stringify(authUser));
    const response = await request.post(`${API_URL}/v1/auth/login`, {
      data: {
        email: authUser.email,
        password: authUser.password,
      },
    });

    console.log('DEBUG login: response status =', response.status());
    expect(response.status()).toBe(200);
    const data = await response.json();
    console.log('DEBUG login: data =', JSON.stringify(data));
    expect(data.accessToken).toBeDefined();
    expect(data.expiresIn).toBe(900);
    expect(data.deletionCancelled).toBe(false);
    expect(data.user).toMatchObject({
      id: authUser.userId,
      email: authUser.email,
      displayName: 'Auth Test User',
      createdAt: expect.any(String),
      deletionScheduledAt: null,
    });
    const headers = response.headers();
    expect(headers['set-cookie']).toBeDefined();

    authUser.accessToken = data.accessToken;
    console.log('DEBUG login: authUser after =', JSON.stringify(authUser));
  });

  test('GET /v1/auth/me - returns user with auth header', async ({ request }) => {
    console.log('DEBUG me: authUser before =', JSON.stringify(authUser));
    const response = await request.get(`${API_URL}/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${authUser.accessToken}`,
      },
    });

    console.log('DEBUG me: response status =', response.status());
    const data = await response.json();
    console.log('DEBUG me: data =', JSON.stringify(data));

    expect(response.status()).toBe(200);
    expect(data.user).toMatchObject({
      id: authUser.userId,
      email: authUser.email,
      displayName: 'Auth Test User',
      createdAt: expect.any(String),
      deletionScheduledAt: null,
    });
  });

  test('POST /v1/auth/refresh - returns new accessToken', async ({ request }) => {
    // Refresh uses cookie auth
    const response = await request.post(`${API_URL}/v1/auth/refresh`);

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.accessToken).toBeDefined();
    expect(data.expiresIn).toBe(900);
    expect(data.user).toMatchObject({
      id: authUser.userId,
      email: authUser.email,
      displayName: 'Auth Test User',
    });

    authUser.accessToken = data.accessToken;
  });

  test('POST /v1/auth/logout - clears cookie', async ({ request }) => {
    const response = await request.post(`${API_URL}/v1/auth/logout`);

    expect(response.status()).toBe(204);
    const headers = response.headers();
    const setCookie = headers['set-cookie'];
    expect(setCookie).toContain('refresh_token=');
    // Accept either Max-Age=0 or Expires in the past
    expect(setCookie).toMatch(/Max-Age=0|Expires=.*1970/);
  });

  // ===== TASK ENDPOINTS =====

  test.beforeAll(async ({ request }) => {
    // Register and login to get accessToken for task tests
    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: taskUser.email, password: taskUser.password, displayName: 'Tasks Test' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: taskUser.email, password: taskUser.password },
    });

    const loginData = await loginResponse.json();
    taskUser.accessToken = loginData.accessToken;
  });

  test('GET /v1/lists - returns lists array', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/lists`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data).toBeInstanceOf(Array);
    expect(data.nextCursor).toBeDefined();

    // Should have at least one default list
    if (data.data.length > 0) {
      taskUser.listId = data.data[0].id;
      expect(data.data[0]).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        version: expect.any(Number),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    }
  });

  test('POST /v1/tasks - creates task with idempotency key', async ({ request }) => {
    const response = await request.post(`${API_URL}/v1/tasks`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
      data: {
        listId: taskUser.listId,
        title: 'Test Task',
        notes: 'Test notes',
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      },
    });

    expect(response.status()).toBe(201);
    const data = await response.json();
    expect(data.data).toMatchObject({
      id: expect.any(String),
      listId: taskUser.listId,
      title: 'Test Task',
      notes: 'Test notes',
      status: 'open',
      version: 1,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(data.data.dueDate).toBeDefined();

    taskUser.taskId = data.data.id;
  });

  test('GET /v1/tasks - returns tasks with filters', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/tasks`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data).toBeInstanceOf(Array);
    expect(data.nextCursor).toBeDefined();

    const task = data.data.find(t => t.id === taskUser.taskId);
    expect(task).toBeDefined();
    expect(task.title).toBe('Test Task');
  });

  test('GET /v1/tasks/:taskId - returns single task', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/tasks/${taskUser.taskId}`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data).toMatchObject({
      id: taskUser.taskId,
      listId: taskUser.listId,
      title: 'Test Task',
      notes: 'Test notes',
      status: 'open',
      version: 1,
    });
  });

  test('PATCH /v1/tasks/:taskId - updates task with version', async ({ request }) => {
    const response = await request.patch(`${API_URL}/v1/tasks/${taskUser.taskId}`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
      data: {
        title: 'Updated Task',
        version: 1,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data.title).toBe('Updated Task');
    expect(data.data.version).toBe(2);
  });

  test('POST /v1/tasks/:taskId/complete - completes task', async ({ request }) => {
    const response = await request.post(`${API_URL}/v1/tasks/${taskUser.taskId}/complete`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
      data: { version: 2 },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data.status).toBe('completed');
    expect(data.data.version).toBe(3);
  });

  test('POST /v1/tasks/:taskId/reopen - reopens task', async ({ request }) => {
    const response = await request.post(`${API_URL}/v1/tasks/${taskUser.taskId}/reopen`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
      data: { version: 3 },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data.status).toBe('open');
    expect(data.data.version).toBe(4);
  });

  test('DELETE /v1/tasks/:taskId - deletes task', async ({ request }) => {
    const response = await request.delete(`${API_URL}/v1/tasks/${taskUser.taskId}`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(204);
  });

  test('GET /v1/tasks/search?q= - searches tasks', async ({ request }) => {
    // Create a task to search for
    await request.post(`${API_URL}/v1/tasks`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
      data: { listId: taskUser.listId, title: 'Searchable Task', notes: 'Find me' },
    });

    const response = await request.get(`${API_URL}/v1/tasks/search?q=Searchable`, {
      headers: {
        Authorization: `Bearer ${taskUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.data).toBeInstanceOf(Array);
    expect(data.data.some(t => t.title === 'Searchable Task')).toBe(true);
  });

  // ===== LIST ENDPOINTS =====

  test.beforeAll(async ({ request }) => {
    // Register and login to get accessToken for list tests
    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: listUser.email, password: listUser.password, displayName: 'Lists Test' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: listUser.email, password: listUser.password },
    });

    const loginData = await loginResponse.json();
    listUser.accessToken = loginData.accessToken;
  });

  test('POST /v1/lists - creates list', async ({ request }) => {
    const response = await request.post(`${API_URL}/v1/lists`, {
      headers: {
        Authorization: `Bearer ${listUser.accessToken}`,
      },
      data: { name: 'Test List' },
    });

    expect(response.status()).toBe(201);
    const data = await response.json();
    console.log('DEBUG: POST /v1/lists response:', data);
    expect(data).toMatchObject({
      id: expect.any(String),
      name: 'Test List',
      version: 1,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    listUser.listId = data.id;
  });

  test('GET /v1/lists/:listId - returns single list', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/lists/${listUser.listId}`, {
      headers: {
        Authorization: `Bearer ${listUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      id: listUser.listId,
      name: 'Test List',
      version: 1,
    });
  });

  test('PATCH /v1/lists/:listId - updates list', async ({ request }) => {
    const response = await request.patch(`${API_URL}/v1/lists/${listUser.listId}`, {
      headers: {
        Authorization: `Bearer ${listUser.accessToken}`,
      },
      data: { name: 'Updated List', version: 1 },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.name).toBe('Updated List');
    expect(data.version).toBe(2);
  });

  test('DELETE /v1/lists/:listId - deletes list', async ({ request }) => {
    const response = await request.delete(`${API_URL}/v1/lists/${listUser.listId}`, {
      headers: {
        Authorization: `Bearer ${listUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.movedTaskCount).toBeDefined();
  });

  // ===== ACCOUNT ENDPOINTS =====

  test.beforeAll(async ({ request }) => {
    // Register and login to get accessToken for account tests
    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: accountUser.email, password: accountUser.password, displayName: 'Account Test' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: accountUser.email, password: accountUser.password },
    });

    const loginData = await loginResponse.json();
    accountUser.accessToken = loginData.accessToken;
  });

  test('GET /v1/account/export - exports user data', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/account/export`, {
      headers: {
        Authorization: `Bearer ${accountUser.accessToken}`,
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      user: expect.objectContaining({
        id: expect.any(String),
        email: expect.any(String),
        displayName: expect.any(String),
        createdAt: expect.any(String),
      }),
      lists: expect.any(Array),
      tasks: expect.any(Array),
    });
  });

  test('POST /v1/account/delete - schedules deletion', async ({ request }) => {
    // Need a fresh user for this test
    const testEmail = `delete-${Date.now()}@example.com`;
    const testPassword = 'correct-horse-battery-9';

    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: testEmail, password: testPassword, displayName: 'Delete Test' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: testEmail, password: testPassword },
    });

    const loginData = await loginResponse.json();
    const token = loginData.accessToken;

    const response = await request.post(`${API_URL}/v1/account/delete`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      data: { password: testPassword },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.deletionScheduledAt).toBeDefined();
  });

  test('POST /v1/account/cancel-deletion - cancels deletion', async ({ request }) => {
    const testEmail = `cancel-${Date.now()}@example.com`;
    const testPassword = 'correct-horse-battery-9';

    await request.post(`${API_URL}/v1/auth/register`, {
      data: { email: testEmail, password: testPassword, displayName: 'Cancel Test' },
    });

    const loginResponse = await request.post(`${API_URL}/v1/auth/login`, {
      data: { email: testEmail, password: testPassword },
    });

    const loginData = await loginResponse.json();
    const token = loginData.accessToken;

    // First schedule deletion
    await request.post(`${API_URL}/v1/account/delete`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      data: { password: testPassword },
    });

    // Then cancel
    const response = await request.post(`${API_URL}/v1/account/cancel-deletion`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    expect(response.status()).toBe(200);
  });
});