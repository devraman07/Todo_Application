import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../../../server.js';

// Mock the database and services
vi.mock('../../db/index.js', () => ({
  default: {
    execute: vi.fn(),
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
  },
}));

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

describe('POST /v1/auth/register', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should register a new user successfully', async () => {
    const mockUser = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      displayName: 'Test User',
      createdAt: new Date().toISOString(),
      deletedAt: null,
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
    };

    userService.register.mockResolvedValue(mockUser);

    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
        displayName: 'Test User',
      })
      .expect(201);

    expect(response.body).toHaveProperty('user');
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('expiresIn', 900);
    expect(response.body.user).toHaveProperty('id', mockUser.id);
    expect(response.body.user).toHaveProperty('email', mockUser.email);
    expect(response.body.user).toHaveProperty('displayName', mockUser.displayName);
  });

  it('should return 400 when email is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        password: 'StrongPassword123!',
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('One or more fields are invalid.');
  });

  it('should return 400 when password is missing', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
  });

  it('should return 400 when email format is invalid', async () => {
    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'invalid-email',
        password: 'StrongPassword123!',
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
        password: 'short',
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
        password: longPassword,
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
        password: 'password1234', // 12 bytes, passes length check but is common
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
        displayName: 'a'.repeat(101),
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
        displayName: '', // empty string should fail validation
      })
      .expect(400);

    expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
    expect(response.body.error.message).toBe('displayName must be between 1 and 100 characters.');
  });

  it('should set httpOnly refresh token cookie', async () => {
    const mockUser = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      email: 'test@example.com',
      displayName: 'Test User',
      createdAt: new Date().toISOString(),
      deletedAt: null,
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
    };

    userService.register.mockResolvedValue(mockUser);

    const response = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'StrongPassword123!',
      })
      .expect(201);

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