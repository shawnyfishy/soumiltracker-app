import { proof } from './proof.ts';

export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/proof') return new Response('Not built yet', { status: 404 });
    return Response.json(await proof(fetch, env.FRED_KEY), { headers: { 'Cache-Control': 'private, no-store' } });
  },
  async scheduled(_event, env) {
    console.log(JSON.stringify(await proof(fetch, env.FRED_KEY)));
  },
} satisfies ExportedHandler<Env>;
