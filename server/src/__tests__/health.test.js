import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../server.js';

const { mockExecute } = vi.hoisted(() => ({
  mockExecute: vi.fn(),
}));

vi.mock('../db/index.js', () => {
  const mockDb = {
    execute: mockExecute,
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
  };
  return {
    default: mockDb,
    db: mockDb,
    pool: {},
  };
});

describe('Health check endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET / (root)', () => {
    it('should return "Todo API Running"', async () => {
      const response = await request(app)
        .get('/')
        .expect(200);

      expect(response.text).toBe('Todo API Running');
    });
  });

  describe('GET /health/live (liveness probe)', () => {
    it('should return ok status', async () => {
      const response = await request(app)
        .get('/health/live')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
    });
  });

  describe('GET /health/ready (readiness probe)', () => {
    it('should return ok status when database is reachable', async () => {
      mockExecute.mockResolvedValue(undefined);

      const response = await request(app)
        .get('/health/ready')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('database', 'ok');
    });

    it('should return 503 when database is unreachable', async () => {
      mockExecute.mockRejectedValue(new Error('Connection failed'));

      const response = await request(app)
        .get('/health/ready')
        .expect(503);

      expect(response.body).toHaveProperty('status', 'unavailable');
      expect(response.body).toHaveProperty('database', 'unreachable');
    });
  });
});