import { defineConfig } from 'vitest/config';

// Tests run in Node against a real SQLite file. Turso runs SQLite too, but first reads each statement with its own
// parser, which refuses some SQL this SQLite runs: `npm run check:sql` reads every statement the tests send that way.
// Each test file gets its own process: the SQLite library crashes Node when it closes inside a worker thread.
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], pool: 'forks' },
});
