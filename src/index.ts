import { JOBS } from './jobs.ts';
import { proof } from './proof.ts';
import { log } from './store.ts';
import type { Deps } from './prices.ts';

// Cloudflare's fetch refuses to run when it is passed around by itself, so it is wrapped.
const deps = (env: Env): Deps => ({ db: env.DB, fetch: (url, init) => fetch(url, init), now: Date.now, fredKey: env.FRED_KEY });

export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/proof') return new Response('Not built yet', { status: 404 });
    return Response.json(await proof(fetch, env.FRED_KEY), { headers: { 'Cache-Control': 'private, no-store' } });
  },
  async scheduled(event, env) {
    try {
      const job = JOBS[event.cron];
      if (!job) throw new Error('No job for this schedule');
      await job(deps(env));
    } catch (e) {
      await log(env.DB, event.cron, 'This app', false, e instanceof Error ? e.message : String(e));
      throw e;
    }
  },
} satisfies ExportedHandler<Env>;
