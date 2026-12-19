import { api } from './api.ts';
import { isLocal, login, sameOrigin, signedIn } from './auth.ts';
import type { Db } from './db.ts';
import { JOBS } from './jobs.ts';
import { proof } from './proof.ts';
import { SCHEDULE } from './schedule.ts';
import { start, type Homes } from './start.ts';
import { log } from './store.ts';
import type { Deps } from './prices.ts';

// Everything the app answers, on Vercel and on this PC alike: the timed jobs, the password, then the prices.
// The pages themselves are plain files the host serves without asking this code.

const PRIVATE = { 'Cache-Control': 'private, no-store' };
const said = (status: number, error: string) => Response.json({ error }, { status, headers: PRIVATE });

// fetch is looked up at each call, so a test can swap it.
const deps = (env: Env, frozen?: string): Deps => ({
  db: env.DB, fetch: (url, init) => fetch(url, init), now: frozen ? () => Date.parse(frozen) : Date.now, frozen: !!frozen, fredKey: env.FRED_KEY,
});

/** Vercel may hand the function the address with the original path in `__path`. This puts it back. */
async function original(req: Request): Promise<Request> {
  const url = new URL(req.url), path = url.searchParams.get('__path');
  if (path === null) return req;
  url.searchParams.delete('__path');
  url.pathname = path;
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer();
  return new Request(url, { method: req.method, headers: req.headers, body });
}

/** Vercel sends CRON_SECRET with each timed job. Compared so the time taken gives nothing away. */
function cronAllowed(req: Request, env: Env): boolean {
  if (isLocal(req, env)) return true;
  const key = env.CRON_SECRET ?? '', sent = req.headers.get('Authorization') ?? '', want = 'Bearer ' + key;
  if (key.length < 16) return false;
  let diff = sent.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= (sent.charCodeAt(i) || 0) ^ want.charCodeAt(i);
  return diff === 0;
}

async function runJob(req: Request, env: Env, path: string, homes?: Homes): Promise<Response> {
  if (!cronAllowed(req, env)) return said(401, 'Not allowed.');
  const entry = SCHEDULE.find(s => s.path === path);
  if (!entry) return said(404, 'No such job.');
  await ready(env, homes);
  try {
    await JOBS[entry.job](deps(env));
    return Response.json({ ok: true }, { headers: PRIVATE });
  } catch (e) {
    console.error(e);
    await log(env.DB, entry.job, 'This app', false, e instanceof Error ? e.message : String(e)).catch(() => {});
    return said(500, 'The job failed. The reason is in the log.');
  }
}

const started = new WeakMap<Db, Promise<void>>();
/** Sets up the database once for each copy of the app. A failure is tried again on the next request. */
function ready(env: Env, homes?: Homes): Promise<void> {
  if (!started.has(env.DB)) started.set(env.DB, start(deps(env), homes).catch(e => { started.delete(env.DB); throw e; }));
  return started.get(env.DB)!;
}

/** `homes` is the India and Abu Dhabi figures the build packed in, saved the first time the app runs. */
export async function handle(raw: Request, env: Env, homes?: Homes): Promise<Response> {
  try {
    const req = await original(raw), { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/jobs/')) return await runJob(req, env, pathname, homes);
    if (pathname === '/api/login') return await ready(env, homes).then(() => login(req, env, env.DB, Date.now()));
    // Strangers are turned away before the database is touched.
    if (!sameOrigin(req)) return said(403, 'This page is private.');
    if (!(await signedIn(req, env, Date.now()))) return said(401, 'Sign in first.');
    await ready(env, homes);
    if (pathname.startsWith('/api/')) return await api(req, deps(env, isLocal(req, env) ? env.FREEZE : undefined));
    if (pathname === '/proof') return Response.json(await proof(fetch, env.FRED_KEY), { headers: PRIVATE });
    return said(404, 'Not found.');
  } catch (e) {
    console.error(e);
    return said(500, 'Something went wrong here. Try again in a minute.');
  }
}
