import { api } from './api.ts';
import { isLocal, sameOrigin, signedIn } from './auth.ts';
import { JOBS } from './jobs.ts';
import { proof } from './proof.ts';
import { log } from './store.ts';
import type { Deps } from './prices.ts';

// Cloudflare's fetch refuses to run when it is passed around by itself, so it is wrapped.
const deps = (env: Env, frozen?: string): Deps => ({
  db: env.DB, fetch: (url, init) => fetch(url, init), now: frozen ? () => Date.parse(frozen) : Date.now, frozen: !!frozen, fredKey: env.FRED_KEY,
});
const PRIVATE = { 'Cache-Control': 'private, no-store' };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!sameOrigin(req) || !(await signedIn(req, env, Date.now()))) return new Response('This page is private.', { status: 403, headers: PRIVATE });
    const { pathname } = new URL(req.url);
    try {
      if (pathname.startsWith('/api/')) return await api(req, deps(env, isLocal(req, env) ? env.FREEZE : undefined));
      if (pathname === '/proof') return Response.json(await proof(fetch, env.FRED_KEY), { headers: PRIVATE });
      return env.ASSETS ? await env.ASSETS.fetch(req) : new Response('Not found', { status: 404, headers: PRIVATE });
    } catch (e) {
      console.error(e);
      return Response.json({ error: 'Something went wrong here. Try again in a minute.' }, { status: 500, headers: PRIVATE });
    }
  },
  async scheduled(event: { cron: string }, env: Env) {
    try {
      const job = JOBS[event.cron];
      if (!job) throw new Error('No job for this schedule');
      await job(deps(env));
    } catch (e) {
      await log(env.DB, event.cron, 'This app', false, e instanceof Error ? e.message : String(e));
      throw e;
    }
  },
};
