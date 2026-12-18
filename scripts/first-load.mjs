// Loads a year of closes for every followed share and index, from this PC. The Worker cannot do it in one run:
// 73 requests to Yahoo would pass Cloudflare's 10 ms limit. Run the database migration first.
//   node scripts/first-load.mjs                          this PC's copy of the database
//   node scripts/first-load.mjs --persist-to DIR         another local copy
//   node scripts/first-load.mjs --live                   the real app (after npx wrangler login)
// If nothing is followed yet, it adds the starting list first. It only adds days that are missing, never changes a
// saved close, so running it again is safe. A close that needs correcting is the timed jobs' work: they log it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchChart } from '../src/feeds/yahoo.ts';
import { localDate } from '../src/calendar.ts';
import { finalCloses } from '../src/jobs.ts';
import { INDEXES, START } from '../src/list.ts';
import { YAHOO } from '../src/prices.ts';
import { HISTORY_SQL, USUAL_SQL } from '../src/store.ts';

const args = process.argv.slice(2), root = join(import.meta.dirname, '..');
const live = args.includes('--live'), persist = args[args.indexOf('--persist-to') + 1];
const where = live ? ['--remote'] : args.includes('--persist-to') ? ['--local', '--persist-to', persist] : ['--local'];
const d1 = (...more) => execFileSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'soumil', ...where, ...more],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } });
const ask = sql => JSON.parse(d1('--json', '--command', sql))[0].results;
const text = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const MARKETS = ['Qatar', 'Dubai', 'Abu Dhabi', 'India', 'USA'];

const dir = mkdtempSync(join(tmpdir(), 'first-load-')), run = (name, sql) => {
  const file = join(dir, name + '.sql');
  writeFileSync(file, sql);
  d1('--yes', '--file', file);
};
try {
  let followed = ask('SELECT symbol, code, name, full_name AS fullName, market, currency, kind, position FROM shares');
  if (!followed.length) {
    run('list', [...INDEXES, ...START].map(i => `INSERT INTO shares (symbol, code, name, full_name, market, currency, kind, position) VALUES (${
      [i.symbol, i.code, i.name, i.fullName, i.market, i.currency, i.kind, i.position].map(text).join(', ')}) ON CONFLICT (symbol) DO NOTHING;`).join('\n'));
    followed = ask('SELECT symbol, code, name, full_name AS fullName, market, currency, kind, position FROM shares');
    console.log(`Nothing was followed, so the starting list was added: ${followed.length} shares and indexes.`);
  }
  console.log(`Loading a year of closes for ${followed.length} shares and indexes into ${live ? 'the real app' : 'this PC\'s copy'}. About ${Math.ceil(followed.length * 2.5 / 60)} minutes.`);
  const missed = [];
  for (const m of MARKETS) {
    const list = followed.filter(i => i.market === m).sort((a, b) => (a.kind === b.kind ? a.position - b.position : a.kind === 'index' ? -1 : 1));
    if (!list.length) continue;
    const lines = [], table = [];
    for (const i of list) {
      try {
        const rows = finalCloses(i, (await fetchChart(i.symbol, '1y', fetch)).bars, Date.now());
        if (rows.length) lines.push(`INSERT INTO closes (symbol, date, close, volume, source) VALUES ${
          rows.map(r => `(${[i.symbol, r.date, r.close, r.volume, YAHOO].map(text).join(', ')})`).join(', ')} ON CONFLICT (symbol, date) DO NOTHING;`);
        // Yahoo keeps no history for the Gulf indexes and no past Fridays for Dubai, so the app saves its own from launch day.
        const fridays = rows.filter(r => new Date(r.date + 'T12:00Z').getUTCDay() === 5), today = localDate(m, Date.now());
        table.push({ symbol: i.symbol, closes: rows.length, from: rows[0]?.date ?? '', to: rows.at(-1)?.date ?? '', Fridays: fridays.length,
          note: rows.length <= 5 ? 'Yahoo keeps no history for it. The app saves its own from today'
            : m === 'Dubai' && fridays.length && fridays.every(r => r.date === today) ? 'The Friday is today\'s close' : '' });
      } catch (e) {
        missed.push(`${i.symbol}: ${e instanceof Error ? e.message : e}`);
        table.push({ symbol: i.symbol, closes: 'not loaded' });
      }
      await wait(2000);
    }
    lines.push(HISTORY_SQL.replaceAll('?1', text(m)) + ';', USUAL_SQL.replaceAll('?1', text(m)) + ';');
    run(m.replace(' ', '-'), lines.join('\n'));
    console.log(`\n${m}`);
    console.table(table);
  }
  if (missed.length) {
    console.error(`\nNot loaded, run the script again later for these:\n${missed.join('\n')}`);
    process.exitCode = 1;
  }
} finally {
  rmSync(dir, { recursive: true });
}
