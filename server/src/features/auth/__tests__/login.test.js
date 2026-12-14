import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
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

vi.mock('../../../features/users/userRepository.js', () => ({
  userRepository: {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

import { userService } from '../../../features/users/userService.js';
import { userRepository } from '../../../features/users/userRepository.js';
import bcrypt from 'bcryptjs';

describe('POST /v1/auth/login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should login successfully with valid credentials', async () => {
    const mockUser = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      displayName: 'Test User',
      createdAt: new Date().toISOString(),
      deletedAt: null,
      passwordHash: await bcrypt.hash('StrongPassword123!', 12),
    };

    userRepository.findByEmail.mockResolvedValue(mockUser);
    userRepository.update.mockResolvedValue(mockUser);
    userService.login.mockResolvedValue({
      user: mockUser,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      deletionCancelled: false,
    });

    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
      })
      .expect(200);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body).toHaveProperty('deletionCancelled', false);
    expect(response.body.user).toHaveProperty('id', mockUser.id);
    expect(response.body.user).toHaveProperty('email', mockUser.email);
  });

  it('should return 400 when email is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        password: 'StrongPassword123!',
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.details).toEqual([{ field: 'email' }]);
  });

  it('should return 400 when password is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'test@example.com',
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.details).toEqual([{ field: 'password' }]);
  });

  it('should return 401 when credentials are invalid', async () => {
    // User not found
    userRepository.findByEmail.mockResolvedValue(null);
    const error = new Error('Invalid email or password.');
    error.status = 401;
    error.code = 'UNAUTHENTICATED';
    userService.login.mockRejectedValue(error);

    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'WrongPassword123!',
      })
      .expect(401);

    expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
  });

  it('should set httpOnly refresh token cookie on login', async () => {
    const mockUser = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      displayName: 'Test User',
      createdAt: new Date().toISOString(),
      deletedAt: null,
      passwordHash: await bcrypt.hash('StrongPassword123!', 12),
    };

    userRepository.findByEmail.mockResolvedValue(mockUser);
    userRepository.update.mockResolvedValue(mockUser);
    userService.login.mockResolvedValue({
      user: mockUser,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      deletionCancelled: false,
    });

    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
      })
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

  it('should include deletionCancelled flag when account deletion was scheduled', async () => {
    const mockUser = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      displayName: 'Test User',
      createdAt: new Date().toISOString(),
      deletedAt: new Date().toISOString(),
      passwordHash: await bcrypt.hash('StrongPassword123!', 12),
    };

    userRepository.findByEmail.mockResolvedValue(mockUser);
    userRepository.update.mockResolvedValue({ ...mockUser, deletedAt: null });
    userService.login.mockResolvedValue({
      user: { ...mockUser, deletedAt: null },
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      deletionCancelled: true,
    });

    const response = await request(app)
      .post('/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
      })
      .expect(200);

    expect(response.body).toHaveProperty('deletionCancelled', true);
  });
});