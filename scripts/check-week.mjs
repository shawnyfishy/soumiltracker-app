// Prints a week of saved closes to check by eye against each exchange's own website (see docs/week-check.md).
// Every index, and 3 shares per market picked by a fixed rule: the first, middle and last by position.
//   node scripts/check-week.mjs --live                     the real app, the last 7 days
//   node scripts/check-week.mjs --live --from 2027-01-04    from that date on
//   node scripts/check-week.mjs --persist-to DIR           a local copy
// Output is Markdown: paste it into docs/week-check.md and fill the empty columns.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const args = process.argv.slice(2), root = join(import.meta.dirname, '..'), flag = n => args.includes(n) ? args[args.indexOf(n) + 1] : undefined;
const where = args.includes('--live') ? ['--remote'] : flag('--persist-to') ? ['--local', '--persist-to', flag('--persist-to')] : ['--local'];
const from = flag('--from') ?? new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error('Write the date as YYYY-MM-DD');
const ask = sql => JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'soumil', ...where, '--json', '--command', sql],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))[0].results;
const MARKETS = ['Qatar', 'Dubai', 'Abu Dhabi', 'India', 'USA'];

const shares = ask('SELECT symbol, name, market, kind, position FROM shares ORDER BY market, kind, position');
const picked = MARKETS.flatMap(m => {
  const own = shares.filter(s => s.market === m && s.kind === 'share');
  const pick = [...new Set([0, Math.floor((own.length - 1) / 2), own.length - 1])].filter(k => k >= 0 && k < own.length).map(k => own[k]);
  return [...shares.filter(s => s.market === m && s.kind === 'index'), ...pick];
});
// The daily change is worked out the way the app does: against our own previous saved close.
const rows = ask(`
  SELECT symbol, date, close, prev FROM (
    SELECT symbol, date, close, lag(close) OVER (PARTITION BY symbol ORDER BY date) AS prev FROM closes
    WHERE symbol IN (${picked.map(s => `'${s.symbol.replace(/'/g, "''")}'`).join(', ')})
  ) WHERE date >= '${from}' ORDER BY symbol, date`);
const failed = ask(`SELECT datetime(at / 1000, 'unixepoch') AS at, job, source, detail FROM checks WHERE ok = 0 AND at >= ${Date.parse(from)} ORDER BY id`);

const out = [`Closes saved from ${from}, read ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.`, ''];
for (const m of MARKETS) {
  const mine = picked.filter(s => s.market === m);
  if (!mine.length) continue;
  out.push(`### ${m}`, '', '| Share | Date | Our close | Our change, % | Exchange close | Exchange change, % | Within 0.1% and 0.02? |', '|---|---|---|---|---|---|---|');
  for (const s of mine) {
    const own = rows.filter(r => r.symbol === s.symbol);
    if (!own.length) out.push(`| ${s.name} (${s.symbol}) | none saved | | | | | |`);
    for (const r of own) out.push(`| ${s.name} (${s.symbol}) | ${r.date} | ${r.close} | ${r.prev ? ((r.close / r.prev - 1) * 100).toFixed(3) : 'no previous close'} | | | |`);
  }
  out.push('');
}
out.push('### Failed checks in the same days', '', failed.length ? failed.map(f => `- ${f.at} UTC, ${f.job}, ${f.source}: ${f.detail}`).join('\n') : 'None.', '');
console.log(out.join('\n'));
