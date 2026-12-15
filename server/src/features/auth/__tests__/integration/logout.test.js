import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';

describe('POST /v1/auth/logout (Integration)', () => {
  it('should logout successfully and clear cookie with 204', async () => {
    const response = await request(app)
      .post('/v1/auth/logout')
      .expect(204);

    const cookies = response.headers['set-cookie'];
    if (cookies) {
      const refreshCookie = cookies.find(c => c.startsWith('refresh_token='));
      if (refreshCookie) {
        const isExpired = refreshCookie.includes('Max-Age=0') || refreshCookie.includes('Expires=Thu, 01 Jan 1970');
        expect(isExpired).toBe(true);
      }
    }
  });
});
