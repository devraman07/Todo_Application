import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';
import { db } from '../../../../db/index.js';
import { users } from '../../../../schemas/index.js';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';

describe('GET /v1/auth/me (Integration)', () => {
  const testUser = {
    email: 'me-integration@example.com',
    password: 'StrongPassword123!',
    displayName: 'Me Test User'
  };
  let accessToken;

  beforeAll(async () => {
    await db.delete(users).where(eq(users.email, testUser.email));
    const passwordHash = await bcrypt.hash(testUser.password, 12);
    await db.insert(users).values({
      email: testUser.email,
      passwordHash,
      displayName: testUser.displayName,
      deletedAt: null
    });

    // Login to get access token
    const loginRes = await request(app)
      .post('/v1/auth/login')
      .send({
        email: testUser.email,
        password: testUser.password
      });
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await db.delete(users).where(eq(users.email, testUser.email));
  });

  it('should return user profile with valid Bearer token', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body.user).toHaveProperty('email', testUser.email);
    expect(response.body.user).toHaveProperty('displayName', testUser.displayName);
  });

  it('should return 401 when no token is provided', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should return 401 when token is invalid', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });
});
