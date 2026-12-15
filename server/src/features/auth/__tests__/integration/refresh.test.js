import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';
import { db } from '../../../../db/index.js';
import { users } from '../../../../schemas/index.js';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';

describe('POST /v1/auth/refresh (Integration)', () => {
  const testUser = {
    email: 'refresh-integration@example.com',
    password: 'StrongPassword123!',
    displayName: 'Refresh Test User'
  };

  beforeAll(async () => {
    await db.delete(users).where(eq(users.email, testUser.email));
    const passwordHash = await bcrypt.hash(testUser.password, 12);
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

  it('should return 401 when no refresh token cookie is provided', async () => {
    const response = await request(app)
      .post('/v1/auth/refresh')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should return 401 when refresh token is invalid', async () => {
    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', ['refresh_token=invalid_token_hash_or_value'])
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should refresh successfully when valid login gives a cookie', async () => {
    // 1. Login to get valid refresh token cookie
    const loginRes = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email,
        password: testUser.password
      })
      .expect(200);

    const cookies = loginRes.headers['set-cookie'];
    const refreshCookie = cookies.find(c => c.startsWith('refresh_token='));

    // 2. Call refresh endpoint using the cookie
    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [refreshCookie])
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body.user).toHaveProperty('email', testUser.email);

    // Verify new cookie is set
    const newCookies = response.headers['set-cookie'];
    expect(newCookies).toBeDefined();
    const newRefreshCookie = newCookies.find(c => c.startsWith('refresh_token='));
    expect(newRefreshCookie).toBeDefined();
  });
});
