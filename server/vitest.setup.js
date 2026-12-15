import { vi } from 'vitest';

// Set test environment — config loader (.env.test) will supply the rest
process.env.NODE_ENV = 'test';

vi.setConfig({ testTimeout: 10000 });

// Mock console to reduce noise in tests
global.console = {
  ...console,
  log: vi.fn(),
  warn: vi.fn(),
  // error: vi.fn(), // Keep console.error for debugging
};
