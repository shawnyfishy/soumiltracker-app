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
