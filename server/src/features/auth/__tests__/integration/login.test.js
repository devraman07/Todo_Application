import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';
import { db } from '../../../../db/index.js';
import { users } from '../../../../schemas/index.js';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';

describe('POST /v1/auth/login (Integration)', () => {
  const testUser = {
    email: 'login-integration@example.com',
    password: 'StrongPassword123!',
    displayName: 'Login Test User'
  };
  let passwordHash;

  beforeAll(async () => {
    await db.delete(users).where(eq(users.email, testUser.email));
    passwordHash = await bcrypt.hash(testUser.password, 12);
    // Insert test user directly
    await db.insert(users).values({
      email: testUser.email,
      passwordHash,
      displayName: testUser.displayName,
      deletedAt: null
    });
  });

  afterAll(async () => {
    await db.delete(users).where(eq(users.email, testUser.email));
  });

  beforeEach(async () => {
    // Ensure deletedAt is null before each test
    await db.update(users).set({ deletedAt: null }).where(eq(users.email, testUser.email));
  });

  it('should login successfully with valid credentials', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email,
        password: testUser.password
      })
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body).toHaveProperty('deletionCancelled', false);
    expect(response.body.user).toHaveProperty('id');
    expect(response.body.user).toHaveProperty('email', testUser.email);
    expect(response.body.user).toHaveProperty('displayName', testUser.displayName);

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

  it('should return 400 when email is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        password: testUser.password
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
  });

  it('should return 400 when password is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
  });

  it('should return 401 when email does not exist', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'nonexistent@example.com',
        password: testUser.password
      })
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should return 401 when password is incorrect', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email,
        password: 'WrongPassword123!'
      })
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should cancel account deletion and return deletionCancelled: true when logged in user had scheduled deletion', async () => {
    // Schedule deletion
    await db.update(users).set({ deletedAt: new Date() }).where(eq(users.email, testUser.email));

    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email,
        password: testUser.password
      })
      .expect(200);

    expect(response.body).toHaveProperty('deletionCancelled', true);
    // Login endpoint returns deletionScheduledAt (not deletedAt)
    expect(response.body.user.deletionScheduledAt).toBeNull();
  });
});
