// Fills a local database with the prices the approved mockup was drawn from (17 December 2026, 19:18 in Doha),
// for the browser checks and for comparing the app with the mockup. It never touches the real database.
//   npm run seed                      fills .wrangler/mockup
//   npx wrangler dev --persist-to .wrangler/mockup --var FREEZE:2026-12-17T16:18:00Z   shows it
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { buildDubai } from '../src/property/dubai.ts';
import { parseAbuDhabi, parseIndia } from '../src/property/manual.ts';
import { seedFromMockup } from './mockup-seed.ts';

export const PLACE = '.wrangler/mockup';
const place = process.argv[2] ?? PLACE;

execSync(`npx wrangler d1 migrations apply soumil --local --persist-to ${place}`, { stdio: 'ignore', env: { ...process.env, CI: '1' } });
const { env, dispose } = await getPlatformProxy({ persist: { path: place + '/v3' } });
try {
  const db = env.DB;
  const tables = (await db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations'`).all()).results;
  await db.batch(tables.map(t => db.prepare(`DELETE FROM ${t.name}`)));

  const read = f => readFileSync(f, 'utf8'), mockup = read('design/mockup/data.js');
  const D = JSON.parse(mockup.slice(mockup.indexOf('{'), mockup.lastIndexOf('}') + 1));
  const csv = n => read(`test/fixtures/2026-12-17/dubai/${n}.csv`);
  const dubai = buildDubai({
    communities: csv('communities'), bedrooms: csv('community_bedrooms'), monthly: csv('community_monthly'),
    marketMonthly: csv('market_monthly'), marketBedrooms: csv('market_bedrooms'), marketYearly: csv('market_yearly'),
  }, '2026-12-17');
  await seedFromMockup(db, D, {
    dubai: JSON.stringify(dubai), india: JSON.stringify(parseIndia(read('data/india.csv'))), abuDhabi: JSON.stringify(parseAbuDhabi(read('data/abu-dhabi.csv'))),
  });
  const n = await db.prepare('SELECT (SELECT count(*) FROM shares) AS shares, (SELECT count(*) FROM closes) AS closes, (SELECT count(*) FROM quotes) AS quotes').first();
  console.log(`Seeded ${place}: ${n.shares} followed, ${n.closes} closes, ${n.quotes} prices`);
} finally {
  await dispose();
}
