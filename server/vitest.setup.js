import { vi } from 'vitest';

// Mock environment variables
process.env.JWT_SECRET = 'test-secret-key-for-testing-only';
process.env.PORT = '3001';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';

// Global test timeout
vi.setConfig({ testTimeout: 10000 });

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};