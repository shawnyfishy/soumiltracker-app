// npm run import:india      checks data/india.csv
// npm run import:abudhabi   checks data/abu-dhabi.csv
// Shows the saved figures and the CSV's side by side, then saves the CSV's to this PC's copy (.data/local.db).
// The real app takes them by itself: on its first request after a deploy it saves the packed-in figures when
// they are for the same period or a later one. So: edit the CSV, run this, commit, deploy.
// After "--", add --confirm to accept a move over 25%, and --live to compare with the real app's figures
// instead (TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env). Nothing is ever written to the real app from here.
import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTables, fromClient } from '../src/db.ts';
import { compare, parseAbuDhabi, parseIndia } from '../src/property/manual.ts';
import { saveNewer } from '../src/store.ts';

const [kind, ...flags] = process.argv.slice(2), root = join(import.meta.dirname, '..'), live = flags.includes('--live');
const job = { india: ['data/india.csv', parseIndia], abuDhabi: ['data/abu-dhabi.csv', parseAbuDhabi] }[kind];
if (!job) throw new Error('Say which one: india or abuDhabi');
if (live && !process.env.TURSO_DATABASE_URL) throw new Error('Put TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env first (Vercel, Storage, the database, .env.local tab).');
const client = live ? createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN }) : createClient({ url: 'file:' + join(root, '.data/local.db') });
const db = fromClient(client);
try {
  if (!live) await ensureTables(db);
  const now = job[1](readFileSync(join(root, job[0]), 'utf8'));
  const saved = await db.prepare('SELECT body FROM blobs WHERE key = ?1').bind('property:' + kind).first('body');
  const rows = compare(kind, saved ? JSON.parse(saved) : null, now);
  console.log(`Figures through ${now.through}, against ${live ? 'the real app' : 'this PC'}`);
  console.table(rows.map(r => ({ what: r.what, old: r.old ?? 'none', new: r.now ?? 'missing', check: r.far ? 'moved over 25%' : '' })));
  if (rows.some(r => r.far) && !flags.includes('--confirm')) {
    console.error('Check the marked lines against the report, then run it again with --confirm.');
    process.exitCode = 1;
  } else if (live) {
    console.log('The real app saves these on its first request after you commit and deploy.');
  } else {
    await saveNewer(db, 'property:' + kind, JSON.stringify(now));
    console.log('Saved on this PC. Commit and deploy for the real app.');
  }
} finally {
  client.close();
}
