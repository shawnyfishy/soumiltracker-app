import { createClient } from '@libsql/client/web';
import abuDhabi from '../data/abu-dhabi.csv';
import india from '../data/india.csv';
import { handle } from './app.ts';
import { fromClient, type Db } from './db.ts';
import { nodeHandler } from './node.ts';

// The one function Vercel runs. Its settings come from Vercel's environment variables: TURSO_DATABASE_URL and
// TURSO_AUTH_TOKEN from the Turso integration, and PASSWORD, SECRET, CRON_SECRET and FRED_KEY set by hand.

let db: Db | undefined;
/** Made at the first request that needs it, so a missing setting shows in the log instead of breaking every page. */
function database(): Db {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error('TURSO_DATABASE_URL is not set. Install Turso from the Vercel Marketplace and connect it to this project.');
  // libsql:// would open a WebSocket; plain HTTPS suits a function that lives for one request.
  return db ??= fromClient(createClient({ url: url.replace(/^libsql:\/\//, 'https://'), authToken: process.env.TURSO_AUTH_TOKEN }));
}
const lazy: Db = { prepare: sql => database().prepare(sql), batch: list => database().batch(list) };

export default nodeHandler(req => handle(req, { ...process.env, DB: lazy } as Env, { india, abuDhabi }));
