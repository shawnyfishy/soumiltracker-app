import { createScheduledController, env } from 'cloudflare:test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import worker from '../src/index.ts';
import { checks, rates } from '../src/store.ts';
import { emptyDb } from './db.ts';
import { fakeYahoo } from './yahoo-fake.ts';

let db: D1Database;
beforeEach(async () => { db = await emptyDb(); });
afterEach(() => vi.unstubAllGlobals());

const run = (cron: string) => worker.scheduled(createScheduledController({ cron }), env as unknown as Env);

test('a schedule runs its job with the real database', async () => {
  vi.stubGlobal('fetch', fakeYahoo().fetch);
  await run('0 4,6 * * *');
  expect(Object.keys(await rates(db)).sort()).toEqual(['AED', 'INR', 'USD']);
});

test('a job that breaks writes why in the log, and still counts as failed', async () => {
  vi.stubGlobal('fetch', fakeYahoo().fetch);
  await expect(run('1 1 1 1 1')).rejects.toThrow();
  expect((await checks(db, 1))[0]).toMatchObject({ job: '1 1 1 1 1', ok: false, detail: 'No job for this schedule' });
});

const get = (url: string, extra: Partial<Env> = {}, init?: RequestInit) =>
  worker.fetch(new Request(url, init) as Request<unknown, IncomingRequestCfProperties>, { ...(env as unknown as Env), ...extra });

test.each(['/', '/api/base', '/api/live', '/fonts/a.woff2', '/proof', '/nothing'])('without a login %s is refused', async path => {
  const res = await get('https://soumil.example.workers.dev' + path);
  expect([res.status, res.headers.get('Cache-Control')]).toEqual([403, 'private, no-store']);
  expect(await res.text()).not.toContain('share');
});
test('LOCAL and FREEZE do nothing on the real address', async () => {
  expect((await get('https://soumil.example.workers.dev/api/live', { LOCAL: '1', FREEZE: '2026-12-17T16:18:00Z' })).status).toBe(403);
});
test('on this PC the data answers, at the frozen time when one is set', async () => {
  const res = await get('http://localhost:4321/api/live', { LOCAL: '1', FREEZE: '2026-12-17T16:18:00Z' });
  expect((await res.json<any>()).now).toBe(Date.parse('2026-12-17T16:18:00Z'));
});
test('pages come from the built files', async () => {
  const ASSETS = { fetch: async (r: Request) => new Response('file ' + new URL(r.url).pathname) } as unknown as Fetcher;
  expect(await (await get('http://localhost:4321/style.css', { LOCAL: '1', ASSETS })).text()).toBe('file /style.css');
});
test('a fault inside gives a plain message, not its details', async () => {
  const res = await get('http://localhost:4321/api/live', { LOCAL: '1', DB: { prepare() { throw new Error('secret detail'); } } as unknown as D1Database });
  expect([res.status, await res.json()]).toEqual([500, { error: 'Something went wrong here. Try again in a minute.' }]);
});
