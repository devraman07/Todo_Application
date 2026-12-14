import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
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

vi.mock('../../../features/auth/refreshTokensRepository.js', () => ({
  refreshTokensRepository: {
    create: vi.fn(),
    findByHash: vi.fn(),
    revoke: vi.fn(),
  },
}));

import { userService } from '../../../features/users/userService.js';
import { refreshTokensRepository } from '../../../features/auth/refreshTokensRepository.js';

describe('POST /v1/auth/refresh', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const refreshToken = 'valid-refresh-token';
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const familyId = 'family-123';

  beforeEach(() => {
    vi.clearAllMocks();
    userService.getUserById.mockResolvedValue(mockUser);
  });

  it('should refresh access token successfully', async () => {
    const mockTokenRecord = {
      id: 'token-123',
      userId: mockUser.id,
      tokenHash,
      familyId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };

    refreshTokensRepository.findByHash.mockResolvedValue(mockTokenRecord);
    refreshTokensRepository.revoke.mockResolvedValue(undefined);
    refreshTokensRepository.create.mockResolvedValue(undefined);

    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body.user).toHaveProperty('id', mockUser.id);
    expect(response.body.user).toHaveProperty('email', mockUser.email);
  });

  it('should return 401 when refresh token is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/refresh')
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('No refresh token provided');
  });

  it('should return 401 when refresh token is invalid', async () => {
    refreshTokensRepository.findByHash.mockResolvedValue(null);

    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('Invalid or expired refresh token');
  });

  it('should return 401 when refresh token is expired', async () => {
    const mockTokenRecord = {
      id: 'token-123',
      userId: mockUser.id,
      tokenHash,
      familyId,
      expiresAt: new Date(Date.now() - 1000), // Expired
    };

    refreshTokensRepository.findByHash.mockResolvedValue(mockTokenRecord);

    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('Refresh token expired');
    expect(refreshTokensRepository.revoke).toHaveBeenCalledWith('token-123');
  });

  it('should return 403 when Origin header is invalid', async () => {
    const mockTokenRecord = {
      id: 'token-123',
      userId: mockUser.id,
      tokenHash,
      familyId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };

    refreshTokensRepository.findByHash.mockResolvedValue(mockTokenRecord);

    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .set('Origin', 'http://malicious-site.com')
      .expect(403);

    expect(response.body.error).toHaveProperty('code', 'FORBIDDEN');
    expect(response.body.error.message).toBe('Invalid or missing Origin header');
  });

  it('should revoke old token and create new one on refresh', async () => {
    const mockTokenRecord = {
      id: 'token-123',
      userId: mockUser.id,
      tokenHash,
      familyId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };

    refreshTokensRepository.findByHash.mockResolvedValue(mockTokenRecord);
    refreshTokensRepository.revoke.mockResolvedValue(undefined);
    refreshTokensRepository.create.mockResolvedValue(undefined);

    await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .expect(200);

    expect(refreshTokensRepository.revoke).toHaveBeenCalledWith('token-123');
    expect(refreshTokensRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: mockUser.id,
        familyId,
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      })
    );
  });

  it('should set new httpOnly refresh token cookie on refresh', async () => {
    const mockTokenRecord = {
      id: 'token-123',
      userId: mockUser.id,
      tokenHash,
      familyId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };

    refreshTokensRepository.findByHash.mockResolvedValue(mockTokenRecord);
    refreshTokensRepository.revoke.mockResolvedValue(undefined);
    refreshTokensRepository.create.mockResolvedValue(undefined);

    const response = await request(app)
      .post('/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${refreshToken}`])
      .expect(200);

    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const refreshCookie = cookies.find(c => c.startsWith('refresh_token='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Secure');
    expect(refreshCookie).toContain('SameSite=Strict');
    expect(refreshCookie).toContain('Path=/v1/auth');
  });
});