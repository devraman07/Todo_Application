import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';
import { db } from '../../../../db/index.js';
import { users } from '../../../../schemas/index.js';
import { eq } from 'drizzle-orm';

describe('POST /v1/auth/register (Integration)', () => {
  const testUser = {
    email: 'test-integration@example.com',
    password: 'StrongPassword123!',
    displayName: 'Integration Test User'
  };

  beforeAll(async () => {
    // Clean up any existing test user
    await db.delete(users).where(eq(users.email, testUser.email));
  });

  afterAll(async () => {
    // Clean up test user
    await db.delete(users).where(eq(users.email, testUser.email));
  });

  it('should register a new user successfully with 201', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send(testUser)
      .expect(201);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body.user).toHaveProperty('id');
    expect(response.body.user).toHaveProperty('email', testUser.email);
    expect(response.body.user).toHaveProperty('displayName', testUser.displayName);
    expect(response.body.user).toHaveProperty('createdAt');
    expect(response.body.user).toHaveProperty('deletedAt', null);

    // Verify cookie is set
    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const refreshCookie = cookies.find(c => c.startsWith('refresh_token='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Secure');
    expect(refreshCookie).toContain('SameSite=Strict');
    expect(refreshCookie).toContain('Path=/v1/auth');
  });

  it('should return 409 when email already exists', async () => {
    // First registration succeeds (or user exists from previous test)
    await request(app)
      .post('/v1/auth/register')
      .send(testUser);

    // Second registration should fail
    const response = await request(app)
      .post('/v1/auth/register')
      .send(testUser)
      .expect(409);

    expect(response.body.error).toHaveProperty('code', 'CONFLICT');
    expect(response.body.error.message).toBe('Unable to create account with these details.');
  });

  it('should return 400 when email is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        password: 'StrongPassword123!'
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('One or more fields are invalid.');
  });

  it('should return 400 when password is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com'
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
  });

  it('should return 400 when email format is invalid', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'invalid-email',
        password: 'StrongPassword123!'
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('Invalid email format.');
  });

  it('should return 400 when password is too short (< 12 bytes)', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'short'
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('Password must be between 12 and 72 bytes.');
  });

  it('should return 400 when password is too long (> 72 bytes)', async () => {
    const longPassword = 'a'.repeat(73);
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: longPassword
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('Password must be between 12 and 72 bytes.');
  });

  it('should return 400 when password is a common password', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'password1234' // 12 bytes, passes length check but is common
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('Password is too common. Please choose a stronger password.');
  });

  it('should return 400 when displayName exceeds 100 characters', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
        displayName: 'a'.repeat(101)
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('displayName must be between 1 and 100 characters.');
  });

  it('should return 400 when displayName is empty string', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
        displayName: ''
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('displayName must be between 1 and 100 characters.');
  });
});
