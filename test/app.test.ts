import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../src/app.ts';
import type { Db } from '../src/db.ts';
import { JOBS } from '../src/jobs.ts';
import { checks, rates } from '../src/store.ts';
import { emptyDb } from './db.ts';
import { fakeYahoo, type Fake } from './yahoo-fake.ts';

const APP = 'https://soumil.example.app', CRON_SECRET = 'c'.repeat(24);
let db: Db, y: Fake;
const env = (edit: Partial<Env> = {}): Env => ({ DB: db, PASSWORD: 'correct horse battery', SECRET: 'k'.repeat(40), CRON_SECRET, ...edit });
beforeEach(async () => {
  db = await emptyDb();
  y = fakeYahoo();
  vi.stubGlobal('fetch', y.fetch);
});
afterEach(() => vi.unstubAllGlobals());

const get = (url: string, headers: Record<string, string> = {}, e = env()) => handle(new Request(url, { headers }), e);
const job = (path: string, auth?: string, e = env()) => get(APP + path, auth === undefined ? {} : { Authorization: auth }, e);
const signIn = async () => {
  const res = await handle(new Request(APP + '/api/login', { method: 'POST', headers: { Origin: APP }, body: JSON.stringify({ password: 'correct horse battery' }) }), env());
  return res.headers.get('Set-Cookie')!.split(';')[0];
};

describe('the timed jobs', () => {
  test.each([
    ['no key', undefined, {}], ['a wrong key', 'Bearer ' + 'x'.repeat(24), {}], ['the key without Bearer', CRON_SECRET, {}],
    ['no CRON_SECRET set', 'Bearer undefined', { CRON_SECRET: undefined }], ['a short CRON_SECRET', 'Bearer short', { CRON_SECRET: 'short' }],
  ] as [string, string | undefined, Partial<Env>][])('with %s nothing runs', async (_, auth, edit) => {
    const res = await job('/api/jobs/daily/1', auth, env(edit));
    expect([res.status, y.urls.length, Object.keys(await rates(db)).length]).toEqual([401, 0, 0]);
  });
  test('with the key the job runs on the real database', async () => {
    const res = await job('/api/jobs/daily/2', 'Bearer ' + CRON_SECRET);
    expect(res.status).toBe(200);
    expect(Object.keys(await rates(db)).sort()).toEqual(['AED', 'INR', 'USD']);
  });
  test.each(['/api/jobs/nope/1', '/api/jobs/daily/3', '/api/jobs/daily', '/api/jobs/'])('%s is not a job', async path => {
    expect((await job(path, 'Bearer ' + CRON_SECRET)).status).toBe(404);
  });
  test('a job that breaks writes why in the log under its name, and counts as failed', async () => {
    const real = JOBS.india;
    JOBS.india = async () => { throw new Error('the feed sent nonsense'); };
    try {
      const res = await job('/api/jobs/india/1', 'Bearer ' + CRON_SECRET);
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('nonsense');
      expect((await checks(db, 1))[0]).toMatchObject({ job: 'india', ok: false, detail: 'the feed sent nonsense' });
    } finally {
      JOBS.india = real;
    }
  });
  test('on this PC with LOCAL=1 a job runs without the key, so it can be tried by hand', async () => {
    expect((await job('/api/jobs/daily/1', undefined, env({ LOCAL: '1' }))).status).toBe(401);
    expect((await get('http://localhost:4321/api/jobs/daily/1', {}, env({ LOCAL: '1', CRON_SECRET: undefined }))).status).toBe(200);
  });
});

describe('private', () => {
  test.each(['/api/base', '/api/live', '/api/find?q=qnb', '/api/stars'])('without the password %s gives nothing', async path => {
    const res = await get(APP + path);
    expect([res.status, res.headers.get('Cache-Control')]).toEqual([401, 'private, no-store']);
    expect(await res.text()).not.toMatch(/QNB|share|symbol/i);
  });
  test('the launch check at /proof is gone, also when signed in', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => { throw new TypeError('no outside requests in tests'); }) as typeof fetch;
    try {
      expect((await get(APP + '/proof', { Cookie: await signIn() })).status).toBe(404);
    } finally { globalThis.fetch = real; }
  });
  test('after signing in the prices answer', async () => {
    const res = await get(APP + '/api/live', { Cookie: await signIn() });
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).quotes).toEqual({});
  });
  test('a change sent from another address is refused, even with the cookie', async () => {
    const res = await handle(new Request(APP + '/api/stars', { method: 'PUT', headers: { Cookie: await signIn(), Origin: 'https://evil.example' }, body: '[]' }), env());
    expect(res.status).toBe(403);
  });
  test('LOCAL and FREEZE do nothing on the real address', async () => {
    expect((await get(APP + '/api/live', {}, env({ LOCAL: '1', FREEZE: '2026-12-17T16:18:00Z' }))).status).toBe(401);
  });
  test('on this PC the data answers, at the frozen time when one is set', async () => {
    const res = await get('http://localhost:4321/api/live', {}, env({ LOCAL: '1', FREEZE: '2026-12-17T16:18:00Z' }));
    expect(((await res.json()) as any).now).toBe(Date.parse('2026-12-17T16:18:00Z'));
  });
  test('an address that is not the app answers 404', async () => {
    expect((await get(APP + '/nothing', { Cookie: await signIn() })).status).toBe(404);
  });
  test('a fault inside gives a plain message, not its details', async () => {
    const broken = { prepare() { throw new Error('secret detail'); }, batch() { throw new Error('secret detail'); } } as unknown as Db;
    const res = await get('http://localhost:4321/api/live', {}, env({ LOCAL: '1', DB: broken }));
    expect([res.status, await res.json()]).toEqual([500, { error: 'Something went wrong here. Try again in a minute.' }]);
  });
});

describe('the address Vercel passes on', () => {
  test('a path carried in __path is the one answered, and the rest of the query is kept', async () => {
    const cookie = await signIn();
    const res = await get(APP + '/api?__path=/api/find&q=qnb', { Cookie: cookie });
    expect(res.status).toBe(200);
    expect(y.urls.some(u => u.includes('qnb'))).toBe(true);
    expect(y.urls.some(u => u.includes('__path'))).toBe(false);
  });
  test('a timed job reached through __path still needs its key', async () => {
    expect((await job('/api?__path=/api/jobs/daily/1')).status).toBe(401);
    expect((await job('/api?__path=/api/jobs/daily/1', 'Bearer ' + CRON_SECRET)).status).toBe(200);
  });
  test('the password works through __path too', async () => {
    const req = new Request(APP + '/api?__path=/api/login', { method: 'POST', headers: { Origin: APP }, body: JSON.stringify({ password: 'correct horse battery' }) });
    expect((await handle(req, env())).status).toBe(204);
  });
});
