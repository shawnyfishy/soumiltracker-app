// npm run import:india      reads data/india.csv
// npm run import:abudhabi   reads data/abu-dhabi.csv
// Shows old and new figures side by side first. After "--", add --confirm to accept a move over 25%,
// and --live to load the real app instead of this PC's copy.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, parseAbuDhabi, parseIndia } from '../src/property/manual.ts';

const [kind, ...flags] = process.argv.slice(2), root = join(import.meta.dirname, '..');
const job = { india: ['data/india.csv', parseIndia], abuDhabi: ['data/abu-dhabi.csv', parseAbuDhabi] }[kind];
if (!job) throw new Error('Say which one: india or abuDhabi');
const where = flags.includes('--live') ? '--remote' : '--local';
const wrangler = (...args) => execFileSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'soumil', where, '--json', ...args],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

const now = job[1](readFileSync(join(root, job[0]), 'utf8'));
const saved = JSON.parse(wrangler('--command', `SELECT body FROM blobs WHERE key = 'property:${kind}'`))[0].results[0]?.body;
const rows = compare(kind, saved ? JSON.parse(saved) : null, now);
console.log(`Figures through ${now.through}, ${where === '--remote' ? 'for the real app' : 'for this PC'}`);
console.table(rows.map(r => ({ what: r.what, old: r.old ?? 'none', new: r.now ?? 'missing', check: r.far ? 'moved over 25%' : '' })));
if (rows.some(r => r.far) && !flags.includes('--confirm')) {
  console.error('Nothing was saved. Check the marked lines against the report, then run it again with --confirm.');
  process.exit(1);
}
const dir = mkdtempSync(join(tmpdir(), 'property-')), sql = join(dir, 'load.sql');
try {
  writeFileSync(sql, `INSERT OR REPLACE INTO blobs (key, body) VALUES ('property:${kind}', '${JSON.stringify(now).replace(/'/g, "''")}');`);
  wrangler('--file', sql);
  console.log('Saved.');
} finally {
  rmSync(dir, { recursive: true });
}
