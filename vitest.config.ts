import { defineConfig } from 'vitest/config';

// Tests run in Node against a real SQLite file, the same database engine Turso runs.
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], pool: 'threads' },
});
