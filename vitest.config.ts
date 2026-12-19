import { defineConfig } from 'vitest/config';

// Tests run in Node against a real SQLite file, the same database engine Turso runs. Each test file gets its own
// process: the SQLite library crashes Node when it closes inside a worker thread.
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], pool: 'forks' },
});
