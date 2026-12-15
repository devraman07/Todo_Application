import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../../../server.js';
import { db, pool } from '../../../../db/index.js';
import { sql } from 'drizzle-orm';

describe('Integration Smoke Test', () => {
  beforeAll(async () => {
    // Basic connectivity check
    try {
      await db.execute(sql`SELECT 1`);
    } catch (error) {
      console.error('Failed to connect to the test database:', error);
      throw error;
    }
  });

  afterAll(async () => {
    // We don't close the pool here because it might be shared across tests
    // Vitest will handle process exit, but in a real scenario we might need to close it
  });

  it('GET /health/ready should return 200 and database status ok', async () => {
    const response = await request(app)
      .get('/health/ready')
      .expect(200);

    expect(response.body).toEqual({
      status: 'ok',
      database: 'ok'
    });
  });

  it('GET /health/live should return 200', async () => {
    const response = await request(app)
      .get('/health/live')
      .expect(200);

    expect(response.body).toEqual({
      status: 'ok'
    });
  });
});
