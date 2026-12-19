// Adds the closes missing from the last year, for every followed share and index. The timed jobs save each day's
// close; this is for after an outage longer than both runs of a day, or after bringing back an older copy.
// It only adds days that are missing and never changes a saved close, so running it again is safe.
//   node --env-file=.env scripts/fill-gaps.mjs --live    the real app (TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env)
//   node scripts/fill-gaps.mjs                           this PC's copy (.data/local.db); --db FILE for another
import { createClient } from '@libsql/client';
import { ensureTables, fromClient } from '../src/db.ts';
import { fetchChart } from '../src/feeds/yahoo.ts';
import { finalCloses } from '../src/jobs.ts';
import { YAHOO } from '../src/prices.ts';
import { followed, rebuild } from '../src/store.ts';
import { MARKETS } from '../src/types.ts';

const args = process.argv.slice(2), live = args.includes('--live'), flag = n => args.includes(n) ? args[args.indexOf(n) + 1] : undefined;
if (live && !process.env.TURSO_DATABASE_URL) throw new Error('Put TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env first.');
const client = live ? createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })
  : createClient({ url: 'file:' + (flag('--db') ?? '.data/local.db') });
const db = fromClient(client), wait = ms => new Promise(r => setTimeout(r, ms)), missed = [];
try {
  await ensureTables(db);
  const all = await followed(db);
  console.log(`Checking a year of closes for ${all.length} shares and indexes in ${live ? 'the real app' : 'this PC\'s copy'}. About ${Math.ceil(all.length * 2.5 / 60)} minutes.`);
  for (const m of MARKETS) {
    const list = all.filter(i => i.market === m), table = [];
    if (!list.length) continue;
    for (const i of list) {
      try {
        const rows = finalCloses(i, (await fetchChart(i.symbol, '1y', fetch)).bars, Date.now());
        const { meta } = await db.prepare(`
          INSERT INTO closes (symbol, date, close, volume, source)
          SELECT ?1, value ->> 'date', value ->> 'close', value ->> 'volume', ?2 FROM json_each(?3) WHERE true
          ON CONFLICT (symbol, date) DO NOTHING`).bind(i.symbol, YAHOO, JSON.stringify(rows)).run();
        table.push({ symbol: i.symbol, added: meta.changes, from: rows[0]?.date ?? '', to: rows.at(-1)?.date ?? '' });
      } catch (e) {
        missed.push(`${i.symbol}: ${e instanceof Error ? e.message : e}`);
        table.push({ symbol: i.symbol, added: 'not checked' });
      }
      await wait(2000); // one request every two seconds, as a person reading the pages would
    }
    await rebuild(db, m);
    console.log(`\n${m}`);
    console.table(table);
  }
  if (missed.length) {
    console.error(`\nNot checked, run it again later for these:\n${missed.join('\n')}`);
    process.exitCode = 1;
  }
} finally {
  client.close();
}
