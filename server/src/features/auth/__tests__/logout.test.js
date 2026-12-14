import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../../server.js';

// Mock the services
vi.mock('../../../features/auth/refreshTokensRepository.js', () => ({
  refreshTokensRepository: {
    create: vi.fn(),
    findByHash: vi.fn(),
    revoke: vi.fn(),
  },
}));

vi.mock('../../../features/users/userService.js', () => ({
  userService: {
    getUserById: vi.fn(),
  },
}));

describe('POST /v1/auth/logout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should logout successfully and clear cookie', async () => {
    const response = await request(app)
      .post('/v1/auth/logout')
      .expect(204);

    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    const refreshCookie = cookies.find(c => c.startsWith('refresh_token='));
    expect(refreshCookie).toBeDefined();
    // Cookie can be cleared with either Max-Age=0 or Expires in the past
    const isExpired = refreshCookie.includes('Max-Age=0') || refreshCookie.includes('Expires=Thu, 01 Jan 1970');
    expect(isExpired).toBe(true);
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Secure');
    expect(refreshCookie).toContain('SameSite=Strict');
    expect(refreshCookie).toContain('Path=/v1/auth');
  });

  it('should work without authentication (cookie-based)', async () => {
    // Logout should work even without a valid refresh token
    // The cookie is just cleared client-side
    const response = await request(app)
      .post('/v1/auth/logout')
      .expect(204);

    expect(response.status).toBe(204);
  });
});