// Reads every SQL statement the app sends with the parser Turso's server runs before SQLite sees anything.
// Turso refuses a statement that parser cannot read (SQL_PARSE_ERROR), even when the SQLite in the tests runs it:
// on launch day the history rebuild was refused that way and no share reached the screens.
//   npm run check:sql      needs Rust (rustup.rs): the parser is the Rust crate Turso's server is built with.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const seen = join('.data', 'sql-seen');
rmSync(seen, { recursive: true, force: true });
mkdirSync(seen, { recursive: true });

// 1. The whole test suite, writing down every statement it sends (test/sql/record.ts).
const tests = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.sql.config.ts', '--reporter=dot'], { stdio: 'inherit' });
if (tests.status !== 0) process.exit(tests.status ?? 1);

// 2. Each statement once.
const all = new Set();
for (const f of readdirSync(seen)) for (const s of JSON.parse(readFileSync(join(seen, f), 'utf8'))) all.add(s);

// 3. Turso's parser reads them all.
const check = spawnSync('cargo', ['run', '--quiet', '--release', '--manifest-path', 'tools/sql-check/Cargo.toml'],
  { input: JSON.stringify([...all]), stdio: ['pipe', 'inherit', 'inherit'] });
if (check.error) {
  console.error('This check needs Rust: install it from https://rustup.rs and run it again.');
  process.exit(1);
}
process.exit(check.status ?? 1);
