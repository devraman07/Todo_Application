import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../../server.js';

vi.mock('../../../features/users/userService.js', () => ({
  userService: {
    register: vi.fn(),
    login: vi.fn(),
    getUserById: vi.fn(),
    getAllUsers: vi.fn(),
    deleteUser: vi.fn(),
  },
}));

import { userService } from '../../../features/users/userService.js';

describe('GET /v1/auth/me', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const validToken = jwt.sign(
    { sub: mockUser.id, email: mockUser.email },
    'test-secret-key-for-testing-only',
    { expiresIn: '15m' }
  );

  beforeEach(() => {
    vi.clearAllMocks();
    userService.getUserById.mockResolvedValue(mockUser);
  });

  it('should return current user profile with valid token', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body.user).toHaveProperty('id', mockUser.id);
    expect(response.body.user).toHaveProperty('email', mockUser.email);
    expect(response.body.user).toHaveProperty('displayName', mockUser.displayName);
    expect(response.body.user).toHaveProperty('createdAt', mockUser.createdAt);
    expect(response.body.user).toHaveProperty('deletionScheduledAt', null);
  });

  it('should return 401 when no token is provided', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('No token provided');
  });

  it('should return 401 when token is invalid', async () => {
    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('Invalid token');
  });

  it('should return 401 when token is expired', async () => {
    const expiredToken = jwt.sign(
      { sub: mockUser.id, email: mockUser.email },
      'test-secret-key-for-testing-only',
      { expiresIn: '-1s' }
    );

    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should return user with deletionScheduledAt when account deletion was scheduled', async () => {
    const userWithDeletion = {
      ...mockUser,
      deletedAt: new Date().toISOString(),
    };

    userService.getUserById.mockResolvedValue(userWithDeletion);

    const response = await request(app)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(response.body.user).toHaveProperty('deletionScheduledAt', userWithDeletion.deletedAt);
  });
});