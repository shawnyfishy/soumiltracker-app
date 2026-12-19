// Loaded only by vitest.sql.config.ts. Every SQL text the tests send to the database is written down, so
// scripts/check-sql.mjs can read each one with Turso's own parser: Turso refuses some SQL that the SQLite in the
// tests runs (an ORDER BY inside json_group_array, for one), and the tests alone cannot see that.
import { createClient } from '@libsql/client';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll } from 'vitest';

const seen = new Set<string>();
const text = (s: unknown) => (typeof s === 'string' ? s : (s as { sql: string }).sql);
const client = Object.getPrototypeOf(createClient({ url: ':memory:' }));
for (const name of ['execute', 'batch', 'executeMultiple'] as const) {
  const real = client[name];
  client[name] = function (this: unknown, first: unknown, ...rest: unknown[]) {
    for (const s of Array.isArray(first) ? first : [first]) seen.add(text(s));
    return real.call(this, first, ...rest);
  };
}

afterAll(() => {
  const dir = join(process.cwd(), '.data', 'sql-seen');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${process.pid}-${Date.now()}.json`), JSON.stringify([...seen]));
});
