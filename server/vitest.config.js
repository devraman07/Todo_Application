import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'src/server.js',
        'src/config/**',
        '**/*.test.js',
      ],
    },
    setupFiles: ['./vitest.setup.js'],
    testTimeout: 10000,
    hookTimeout: 10000,
  },
});