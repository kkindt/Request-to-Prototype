import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so tests run in plain Node without the
// Workers runtime. API tests use an in-memory SQLite stand-in for D1.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
