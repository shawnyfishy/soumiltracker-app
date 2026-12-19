import type { Db } from '../src/db.ts';
import { beforeEach, describe, expect, test } from 'vitest';
import { api, type Base, type Live } from '../src/api.ts';
import { closeJob, dailyJob, loadHistory } from '../src/jobs.ts';
import { INDEXES, START } from '../src/list.ts';
import { refresh } from '../src/live.ts';
import type { Deps } from '../src/prices.ts';
import { follow, followed, putBlob, saveCloses, saveRates, setStars, stars } from '../src/store.ts';
import type { Market } from '../src/types.ts';
import { counted, emptyDb } from './db.ts';
import { fakeYahoo, inSpark, type Fake } from './yahoo-fake.ts';

let db: Db, y: Fake, time: number, d: Deps;
const at = (s: string) => { time = Date.parse(s); };
/** Followed, with their year of closes already asked for and a rupee rate saved, as after launch day. */
const followAll = async (...markets: Market[]) => {
  for (const i of [...START, ...INDEXES]) if (markets.includes(i.market)) await follow(db, i);
  await db.prepare("INSERT OR REPLACE INTO claims (key, at) SELECT 'history:' || symbol, ?1 FROM shares").bind(Date.parse('2026-12-16T00:00Z')).run();
  await saveRates(db, [{ currency: 'INR', date: '2026-12-16', rate: 0.0402 }]);
};
const ask = (path: string, init: RequestInit & { json?: unknown } = {}) =>
  api(new Request('http://localhost' + path, { ...init, ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }) }), d);
const live = async () => (await ask('/api/live')).json() as Promise<Live>;
const base = async () => (await ask('/api/base')).json() as Promise<Base>;
const yahoo = () => y.urls.filter(u => u.includes('yahoo')).length;

beforeEach(async () => {
  db = await emptyDb();
  y = fakeYahoo();
  d = { db, fetch: y.fetch, now: () => time, fredKey: 'k' };
});

describe('refreshing while the page is open', () => {
  beforeEach(async () => { await followAll('Qatar'); at('2026-12-17T10:00Z'); });

  test('two visits at once make one set of requests', async () => {
    await Promise.all([ask('/api/live'), ask('/api/live')]);
    expect(yahoo()).toBe(3); // today, the last 5 days, the index
  });
  test('a second visit 4 minutes later makes none, 5 minutes later makes one set', async () => {
    await live();
    time += 4 * 60_000;
    await live();
    expect(yahoo()).toBe(3);
    time += 60_000;
    await live();
    expect(yahoo()).toBe(6);
  });
  test('before the opening and at the weekend nothing is asked', async () => {
    for (const t of ['2026-12-17T06:29Z', '2026-12-18T09:00Z']) { at(t); await live(); }
    expect(yahoo()).toBe(0);
  });
  test('after the close it asks until the close is saved, then stops', async () => {
    at('2026-12-17T10:16Z');
    await live();
    expect(yahoo()).toBe(3);
    expect(await db.prepare('SELECT count(*) AS n FROM closes').first('n')).toBe(0); // one minute after the close is too soon to call it final
    at('2026-12-17T10:40Z');
    await closeJob(d, ['Qatar']);
    const n = yahoo();
    at('2026-12-17T11:00Z');
    await live();
    expect(yahoo()).toBe(n);
  });
  test('if the timed job never ran, opening the page saves the close', async () => {
    at('2026-12-17T15:00Z');
    await live();
    expect(await db.prepare('SELECT count(*) AS n FROM closes').first('n')).toBe(19);
  });
  test('with the clock frozen for tests nothing is asked', async () => {
    d = { ...d, frozen: true };
    await refresh(d);
    expect(yahoo()).toBe(0);
  });
  test('one visit reads two markets at most, and says there is more to fetch', async () => {
    await followAll('Dubai', 'Abu Dhabi', 'India');
    at('2026-12-17T09:30Z');
    const asked = async () => { y.urls.length = 0; const { more } = await live(); return [more, ['.QA', '.AE', 'FADGI', '.NS'].filter(e => y.urls.some(u => /5m/.test(u) && u.includes(e)))]; };
    expect(await asked()).toEqual([true, ['.QA', '.AE']]);
    expect(await asked()).toEqual([false, ['FADGI', '.NS']]);
    expect(await asked()).toEqual([false, []]);
  });
  test('all four daytime markets with 40 shares each stay inside the free limits', async () => {
    await followAll('Dubai', 'Abu Dhabi', 'India');
    for (const [m, end, n] of [['Qatar', '.QA', 22], ['Dubai', '.AE', 24], ['India', '.NS', 24]] as const)
      for (let i = 0; i < n; i++) await follow(db, { ...START.find(s => s.market === m)!, symbol: `S${i}${end}` });
    at('2026-12-17T09:30Z');
    const c = counted(db);
    await api(new Request('http://localhost/api/live'), { ...d, db: c.db });
    expect(y.urls.length).toBeLessThanOrEqual(50);
    expect(c.calls()).toBeLessThanOrEqual(50);
  });
});

describe('what the page gets', () => {
  beforeEach(async () => {
    await followAll('Qatar');
    at('2026-12-17T10:40Z');
    await saveCloses(db, [{ symbol: 'QNBK.QA', date: '2026-12-16', close: 18.68, volume: 1, source: 'x' }]);
    await closeJob(d, ['Qatar']);
  });

  test('each price comes with our own daily change, not Yahoo’s', async () => {
    const q = (await live()).quotes['QNBK.QA'];
    expect(q).toMatchObject({ price: 18.3, pct: expect.closeTo(-2.034, 3), since: null, last: { date: '2026-12-16', close: 18.68 }, state: 'ok' });
    // Yahoo's line that day was Wednesday's, so Thursday shows none.
    expect(q.points).toEqual([]);
  });
  test('a share with no earlier close has no change at all', async () => {
    expect((await live()).quotes['IQCD.QA']).toMatchObject({ pct: null, since: null, last: null });
  });
  test('a slow Yahoo leaves the saved prices, marked as not responding', async () => {
    await followAll('India');
    at('2026-12-17T09:00Z');
    await live();
    at('2026-12-17T09:10Z');
    d = { ...d, fetch: (async () => { throw new DOMException('too slow', 'TimeoutError'); }) as unknown as typeof fetch };
    const { quotes } = await live();
    expect(quotes['TCS.NS']).toMatchObject({ state: 'late', reason: 'Yahoo Finance is not responding', price: expect.any(Number) });
    d = { ...d, fetch: y.fetch };
    at('2026-12-17T09:16Z');
    expect((await live()).quotes['TCS.NS']).toMatchObject({ state: 'ok', reason: '' });
  });
  test('it carries the time, the stars and 10 sources, and may not be stored', async () => {
    await setStars(db, ['QNBK.QA']);
    const res = await ask('/api/live'), body = await res.json() as Live;
    expect(body.now).toBe(time);
    expect(body.stars).toEqual(['QNBK.QA']);
    expect(body.sources.length).toBe(10);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });
});

describe('where the numbers come from', () => {
  const of = async (what: string) => (await live()).sources.find(s => s.what === what)!;

  test('a market that is up to date says when its latest price was', async () => {
    await followAll('Qatar');
    at('2026-12-17T10:40Z');
    await closeJob(d, ['Qatar']);
    expect(await of('Qatar shares and index')).toMatchObject({ source: 'Yahoo Finance', state: 'ok', latest: '2026-12-17', note: '' });
  });
  test('a source that stopped answering says so', async () => {
    await followAll('Qatar');
    at('2026-12-17T10:40Z');
    y.edit(/yahoo/, 429);
    await closeJob(d, ['Qatar']);
    expect(await of('Qatar shares and index')).toMatchObject({ state: 'down', latest: null, note: 'Yahoo Finance is not responding' });
  });
  test('what needs a sign-up is waiting', async () => {
    at('2026-12-17T10:40Z');
    expect(await of('Abu Dhabi shares')).toMatchObject({ state: 'waiting', latest: null, note: 'Waiting for the free exchange sign-up' });
  });
  test('the S&P check says whether it passed, failed or is waiting for its key', async () => {
    await followAll('USA');
    at('2026-12-17T04:00Z');
    await saveCloses(db, [{ symbol: '^GSPC', date: '2026-12-16', close: 6974.08, volume: null, source: 'x' }]);
    await dailyJob(d);
    expect((await of('USA shares and indexes')).check).toBe('St. Louis Fed, next day. Last matched 16 Dec');
    await saveCloses(db, [{ symbol: '^GSPC', date: '2026-12-16', close: 7000, volume: null, source: 'x' }]);
    await dailyJob(d);
    expect((await of('USA shares and indexes')).check).toBe('St. Louis Fed, next day. 16 Dec did not match');
    d = { ...d, fredKey: undefined };
    expect((await of('USA shares and indexes')).check).toBe('St. Louis Fed, once its free key is added');
  });
  test('homes show their period, and say overdue when the next report is late', async () => {
    at('2026-12-17T04:00Z');
    await putBlob(db, 'property:india', '{"through":"2026-09-30"}');
    expect(await of('India homes')).toMatchObject({ state: 'ok', latest: '2026-09-30', note: '' });
    expect(await of('Abu Dhabi homes')).toMatchObject({ state: 'waiting', latest: null });
    at('2027-03-01T04:00Z');
    expect(await of('India homes')).toMatchObject({ state: 'late', latest: '2026-09-30', note: 'Overdue' });
  });
  test('exchange rates show their date', async () => {
    at('2026-12-17T04:00Z');
    await dailyJob(d);
    expect(await of('Exchange rates')).toMatchObject({ state: 'ok', latest: '2026-12-17' });
  });
});

describe('the part that rarely changes', () => {
  test('shares, history, rates and property in one answer', async () => {
    await followAll('Qatar');
    at('2026-12-17T10:40Z');
    const qnb = START[0];
    await loadHistory(d, qnb);
    await dailyJob(d);
    await putBlob(db, 'property:india', '{"x":1}');
    const b = await base();
    expect(b.shares.length).toBe(19);
    expect(b.history['QNBK.QA'].length).toBe(244);
    expect(b.usual['QNBK.QA']).toBeGreaterThan(1e6);
    expect(b.rates).toEqual({ USD: 3.64, AED: expect.closeTo(0.99115, 5), INR: expect.closeTo(0.039444, 6), date: '2026-12-17' });
    expect(b.property).toEqual({ dubai: expect.objectContaining({ through: '2026-11' }), india: { x: 1 }, abuDhabi: null });
  });
  test('an empty app still answers', async () => {
    at('2026-12-17T10:40Z');
    expect(await base()).toMatchObject({ shares: [], history: {}, usual: {}, rates: { USD: 3.64, AED: expect.any(Number), INR: null, date: null } });
    expect((await live()).quotes).toEqual({});
  });
  test('an unchanged base answers 304 with no body, and a changed one answers in full', async () => {
    await followAll('Qatar');
    const first = await ask('/api/base'), tag = first.headers.get('ETag')!;
    await first.text();
    expect(first.headers.get('Cache-Control')).toBe('private, no-cache');
    for (const t of [tag, `W/${tag}`]) { // a host adds W/ when it compresses
      const again = await ask('/api/base', { headers: { 'If-None-Match': t } });
      expect([again.status, await again.text()]).toEqual([304, '']);
    }
    await follow(db, START.find(s => s.symbol === 'AAPL')!);
    const changed = await ask('/api/base', { headers: { 'If-None-Match': tag } });
    expect(changed.status).toBe(200);
    await changed.text();
  });
});

describe('finding and following shares', () => {
  beforeEach(() => at('2026-12-17T12:00Z'));
  const find = async (q: string) => (await ask('/api/find?q=' + encodeURIComponent(q))).json() as Promise<any>;

  test('finds a Dubai share by name', async () => {
    expect(await find('aramex')).toEqual([{ symbol: 'ARMX.AE', code: 'ARMX', name: 'Aramex', market: 'Dubai' }]);
  });
  test('leaves out futures, other countries and shares already followed', async () => {
    await follow(db, { ...START.find(s => s.symbol === 'AAPL')!, symbol: 'KO', code: 'KO' });
    expect((await find('coca cola')).map((r: any) => r.symbol)).toEqual(['COKE', 'KOF', 'CCEP']);
  });
  test('one letter or an empty search asks nobody', async () => {
    expect(await find(' a ')).toEqual([]);
    expect(yahoo()).toBe(0);
  });
  test('Yahoo down gives a plain message', async () => {
    y.edit(/search/, 500);
    const res = await ask('/api/find?q=aramex');
    expect([res.status, await res.json()]).toEqual([502, { error: 'Prices could not be reached. Try again in a minute.' }]);
  });

  test('following loads a year of history and the price', async () => {
    const res = await ask('/api/shares', { method: 'POST', json: { symbol: 'ARMX.AE' } });
    expect([res.status, await res.json()]).toEqual([200, { symbol: 'ARMX.AE', name: 'Aramex', market: 'Dubai' }]);
    const [i] = await followed(db, 'Dubai');
    expect(i).toEqual({ symbol: 'ARMX.AE', code: 'ARMX', name: 'Aramex', fullName: 'Aramex PJSC', market: 'Dubai', currency: 'AED', kind: 'share', position: 0 });
    const b = await base(), q = (await live()).quotes['ARMX.AE'];
    expect(b.history['ARMX.AE'].length).toBeGreaterThan(150);
    expect(q).toMatchObject({ price: 1.93, session: '2026-12-17', state: 'ok', pct: expect.any(Number) });
  });
  test.each([['NOPE.AE', 404, 'NOPE.AE was not found'], ['VOD.L', 400, 'Only shares from Qatar, Dubai, India and the USA can be followed'],
    ['<script>', 400, 'That is not a share symbol'], [42, 400, 'That is not a share symbol']])('following %s is refused', async (symbol, status, error) => {
    const res = await ask('/api/shares', { method: 'POST', json: { symbol } });
    expect([res.status, await res.json()]).toEqual([status, { error }]);
    expect(await followed(db)).toEqual([]);
  });
  test('an index or a fund cannot be followed as a share', async () => {
    y.edit(/chart\/ARMX/, b => { b.chart.result[0].meta.instrumentType = 'ETF'; return b; });
    expect((await ask('/api/shares', { method: 'POST', json: { symbol: 'ARMX.AE' } })).status).toBe(400);
  });
  test('at 40 it says the market is full, and asks Yahoo nothing', async () => {
    for (let i = 0; i < 40; i++) await follow(db, { ...START.find(s => s.market === 'Dubai')!, symbol: `S${i}.AE` });
    const res = await ask('/api/shares', { method: 'POST', json: { symbol: 'ARMX.AE' } });
    expect([res.status, await res.json()]).toEqual([409, { error: 'Dubai is full at 40 shares' }]);
    expect(yahoo()).toBe(0);
  });
  test('stopping removes it everywhere but keeps its history', async () => {
    await ask('/api/shares', { method: 'POST', json: { symbol: 'ARMX.AE' } });
    await setStars(db, ['ARMX.AE']);
    expect((await ask('/api/shares/ARMX.AE', { method: 'DELETE' })).status).toBe(200);
    expect(await followed(db)).toEqual([]);
    expect(await stars(db)).toEqual([]);
    expect((await base()).history).toEqual({});
    expect(await db.prepare('SELECT count(*) AS n FROM closes').first<number>('n')).toBeGreaterThan(150);
  });
  test('an index cannot be removed', async () => {
    await followAll('Abu Dhabi');
    expect((await ask('/api/shares/FADGI.FGI', { method: 'DELETE' })).status).toBe(404);
    expect((await followed(db)).length).toBe(1);
  });
});

describe('stars', () => {
  test('are saved in order', async () => {
    await followAll('Qatar');
    expect((await ask('/api/stars', { method: 'PUT', json: ['IQCD.QA', 'QNBK.QA'] })).status).toBe(200);
    expect(await stars(db)).toEqual(['IQCD.QA', 'QNBK.QA']);
  });
  test.each([[{ a: 1 }], [[1]], [Array(300).fill('A')], ['x']])('%j is refused', async json => {
    expect((await ask('/api/stars', { method: 'PUT', json })).status).toBe(400);
  });
  test('a body that is not data is refused', async () => {
    expect((await ask('/api/stars', { method: 'PUT', body: '{' })).status).toBe(400);
  });
});

test('anything else is not found', async () => {
  at('2026-12-17T12:00Z');
  expect((await ask('/api/nothing')).status).toBe(404);
  expect((await ask('/api/live', { method: 'DELETE' })).status).toBe(404);
});

test('a share that stayed quiet today says since when its change counts', async () => {
  await followAll('Qatar');
  at('2026-12-17T10:40Z');
  await saveCloses(db, [{ symbol: 'QNBK.QA', date: '2026-12-15', close: 18.96, volume: 1, source: 'x' }]);
  y.edit(/spark.*5m/, inSpark('QNBK.QA', r => { r.meta.regularMarketPrice = 18.5; }));
  await closeJob(d, ['Qatar']);
  expect((await live()).quotes['QNBK.QA']).toMatchObject({ price: 18.5, since: '2026-12-15', pct: expect.closeTo(-2.426, 3) });
});
