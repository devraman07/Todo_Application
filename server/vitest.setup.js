import { vi } from 'vitest';

// Mock environment variables
process.env.JWT_SECRET = 'test-secret-key-for-testing-only';
process.env.PORT = '3001';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:todo_password@localhost:5433/todo_test';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';

// Global test timeout
vi.setConfig({ testTimeout: 10000 });

// Mock console.log and console.warn to reduce noise in tests, but keep console.error for debugging
global.console = {
  ...console,
  log: vi.fn(),
  warn: vi.fn(),
  // error: vi.fn(), // Keep console.error for debugging
};