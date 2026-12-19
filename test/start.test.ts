import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test } from 'vitest';
import { api, type Live } from '../src/api.ts';
import { handle } from '../src/app.ts';
import type { Db } from '../src/db.ts';
import { fillHistory } from '../src/jobs.ts';
import { INDEXES, START } from '../src/list.ts';
import type { Deps } from '../src/prices.ts';
import { parseAbuDhabi, parseIndia } from '../src/property/manual.ts';
import { start, type Homes } from '../src/start.ts';
import { blob, follow, followed, putBlob, rates, unfollow } from '../src/store.ts';
import { emptyDb } from './db.ts';
import { fakeYahoo, type Fake } from './yahoo-fake.ts';

const HOMES: Homes = { india: readFileSync('data/india.csv', 'utf8'), abuDhabi: readFileSync('data/abu-dhabi.csv', 'utf8') };
const HOUR = 3_600_000, DAY = 24 * HOUR;
let db: Db, y: Fake, time: number, d: Deps;
beforeEach(async () => {
  db = await emptyDb();
  y = fakeYahoo();
  time = Date.parse('2026-12-19T08:00Z');
  d = { db, fetch: y.fetch, now: () => time, fredKey: 'k' };
});
const closes = async (symbol: string) => db.prepare('SELECT count(*) AS n FROM closes WHERE symbol = ?1').bind(symbol).first<number>('n');
const loaded = async () => (await db.prepare('SELECT count(DISTINCT symbol) AS n FROM closes').first<number>('n'))!;
/** The six shares the saved answers hold a year of closes for. */
const SIX = ['QNBK.QA', 'EMAAR.AE', 'RELIANCE.NS', 'ARMX.AE', 'NVDA', 'NFLX'];
const followSix = async () => {
  for (const symbol of SIX) {
    const known = [...START, ...INDEXES].find(i => i.symbol === symbol);
    const market = symbol.endsWith('.QA') ? 'Qatar' : symbol.endsWith('.AE') ? 'Dubai' : symbol.endsWith('.NS') ? 'India' : 'USA';
    await follow(db, known ?? { symbol, code: symbol.split('.')[0], name: symbol, fullName: symbol, market, currency: 'USD', kind: 'share', position: 0 });
  }
};

describe('an empty database', () => {
  test('gets the starting list of shares and indexes', async () => {
    await start(d, HOMES);
    expect((await followed(db)).map(i => i.symbol).sort()).toEqual([...INDEXES, ...START].map(i => i.symbol).sort());
  });
  test('keeps the starting list exactly: names, kinds and order', async () => {
    await start(d, HOMES);
    const saved = new Map((await followed(db)).map(i => [i.symbol, i]));
    for (const i of [...INDEXES, ...START]) expect(saved.get(i.symbol), i.symbol).toEqual(i);
  });
  test('gets the India and Abu Dhabi home figures', async () => {
    await start(d, HOMES);
    expect(JSON.parse((await blob(db, 'property:india'))!)).toEqual(parseIndia(HOMES.india));
    expect(JSON.parse((await blob(db, 'property:abuDhabi'))!)).toEqual(parseAbuDhabi(HOMES.abuDhabi));
  });
  test('starting again adds nothing, and a share Soumil removed stays removed', async () => {
    await start(d, HOMES);
    await unfollow(db, 'QNBK.QA');
    await start(d, HOMES);
    expect((await followed(db)).length).toBe(INDEXES.length + START.length - 1);
  });
  test('newer home figures already saved are kept; older ones are replaced', async () => {
    const newer = JSON.stringify({ ...parseIndia(HOMES.india), through: '2099-03-31' });
    const older = JSON.stringify({ ...parseAbuDhabi(HOMES.abuDhabi), through: '2001-06-30' });
    await putBlob(db, 'property:india', newer);
    await putBlob(db, 'property:abuDhabi', older);
    await start(d, HOMES);
    expect(await blob(db, 'property:india')).toBe(newer);
    expect(JSON.parse((await blob(db, 'property:abuDhabi'))!)).toEqual(parseAbuDhabi(HOMES.abuDhabi));
  });
  test('a correction to the same period replaces the saved figures, and the same figures write nothing', async () => {
    const fixed = parseIndia(HOMES.india), wrong = JSON.stringify({ ...fixed, cities: fixed.cities.slice(1) });
    await putBlob(db, 'property:india', wrong);
    await start(d, HOMES);
    expect(JSON.parse((await blob(db, 'property:india'))!)).toEqual(fixed);
    const at = await db.prepare("SELECT at FROM blobs WHERE key = 'property:india'").first<number>('at');
    await new Promise(r => setTimeout(r, 5));
    await start(d, HOMES);
    expect(await db.prepare("SELECT at FROM blobs WHERE key = 'property:india'").first<number>('at')).toBe(at);
  });
  test('a home-figures file that cannot be read is logged and the rest still starts', async () => {
    await start(d, { india: 'city,quarter_end,price_sqft\nMumbai,not a date,abc\n', abuDhabi: HOMES.abuDhabi });
    expect((await followed(db)).length).toBe(INDEXES.length + START.length);
    expect(await blob(db, 'property:india')).toBeNull();
    expect(JSON.parse((await blob(db, 'property:abuDhabi'))!)).toEqual(parseAbuDhabi(HOMES.abuDhabi));
    const said = await db.prepare("SELECT detail FROM checks WHERE ok = 0").all<{ detail: string }>();
    expect(said.results.map(r => r.detail)).toEqual([expect.stringMatching(/^The India home figures packed into the app could not be read: /)]);
  });
  test('the first request to the app sets it up', async () => {
    await handle(new Request('http://localhost:4321/api/live'), { DB: db, LOCAL: '1', FREEZE: '2026-12-17T16:18:00Z' }, HOMES);
    expect((await followed(db)).length).toBe(INDEXES.length + START.length);
    expect(await blob(db, 'property:india')).not.toBeNull();
  });
});

describe('a year of closes for shares that have none', () => {
  test('a few at a time, saying more are waiting', async () => {
    await followSix();
    expect(await fillHistory(d, 4)).toBe(true);
    expect(await loaded()).toBe(4);
    expect(await fillHistory(d, 4)).toBe(false);
    expect(await loaded()).toBe(6);
  });
  test('shares that already have closes are left alone', async () => {
    await followSix();
    await fillHistory(d, 6);
    y.reset();
    expect(await fillHistory(d, 6)).toBe(false);
    expect(y.urls).toEqual([]);
  });
  test('a share Yahoo keeps no history for is asked again only after a week', async () => {
    await followSix();
    y.edit(/chart\/QNBK\.QA\?range=1y/, b => { b.chart.result[0].timestamp = []; b.chart.result[0].indicators.quote[0] = { open: [], high: [], low: [], close: [], volume: [] }; return b; });
    await fillHistory(d, 6);
    expect(await closes('QNBK.QA')).toBe(0);
    y.reset();
    time += 6 * DAY;
    expect(await fillHistory(d, 6)).toBe(false);
    expect(y.urls.some(u => u.includes('QNBK'))).toBe(false);
    time += DAY;
    await fillHistory(d, 6);
    expect(y.urls.some(u => u.includes('QNBK'))).toBe(true);
  });
  test('a share Yahoo did not answer for is asked again an hour later, not at once', async () => {
    await followSix();
    y.edit(/chart\/NVDA\?range=1y/, 503);
    await fillHistory(d, 6);
    expect(await closes('NVDA')).toBe(0);
    y.reset();
    expect(await fillHistory(d, 6)).toBe(false);
    expect(y.urls).toEqual([]);
    time += HOUR;
    await fillHistory(d, 6);
    expect(await closes('NVDA')).toBeGreaterThan(200);
  });
  test('with the clock frozen for tests nothing is fetched', async () => {
    await followSix();
    expect(await fillHistory({ ...d, frozen: true }, 6)).toBe(false);
    expect(y.urls).toEqual([]);
  });
  test('while history is missing, the page is told to ask again at once', async () => {
    await followSix();
    const live = async () => ((await (await api(new Request('http://localhost/api/live'), d)).json()) as Live).more;
    for (const symbol of ['QNBK.QA', 'NVDA']) await follow(db, { ...(await followed(db)).find(i => i.symbol === symbol)!, symbol: symbol + 'X' });
    expect(await live()).toBe(true);
    expect(await live()).toBe(false);
    expect(await loaded()).toBe(6);
  });
  test('launching on a trading day: the first visits save today\'s close, and the year still comes', async () => {
    await followSix();
    for (const i of INDEXES) await follow(db, i); // as in the starting list
    time = Date.parse('2026-12-17T16:18Z'); // Thursday, every market but the USA closed
    const live = async () => ((await (await api(new Request('http://localhost/api/live'), d)).json()) as Live).more;
    for (let k = 0; k < 20 && (await live()); k++);
    for (const symbol of SIX) expect([symbol, await closes(symbol)]).toEqual([symbol, expect.any(Number)]);
    for (const symbol of ['QNBK.QA', 'EMAAR.AE', 'RELIANCE.NS', 'NVDA']) expect(await closes(symbol), symbol).toBeGreaterThan(190);
  });
  test('a close saved by the close job does not stop the year', async () => {
    await followSix();
    time = Date.parse('2026-12-17T16:18Z');
    const { closeJob } = await import('../src/jobs.ts');
    await closeJob(d, ['Qatar', 'India']);
    expect(await closes('QNBK.QA')).toBe(1);
    await fillHistory(d, Infinity);
    for (const symbol of ['QNBK.QA', 'RELIANCE.NS']) expect(await closes(symbol), symbol).toBeGreaterThan(190);
  });
  test('the year never changes a close already saved', async () => {
    await followSix();
    await db.prepare("INSERT INTO closes (symbol, date, close, volume, source) VALUES ('QNBK.QA', '2026-12-16', 99.5, 1, 'This app')").run();
    await fillHistory(d, 6);
    expect(await closes('QNBK.QA')).toBeGreaterThan(190);
    expect(await db.prepare("SELECT close FROM closes WHERE symbol = 'QNBK.QA' AND date = '2026-12-16'").first<number>('close')).toBe(99.5);
  });
  test('closes saved without the history the screens read are shown after the next visit', async () => {
    // Launch day on Turso: each year of closes was saved, then the history rebuild was refused, and since the
    // closes were in, nothing ever rebuilt it. Every share stayed off the screens.
    await followSix();
    await fillHistory(d, 6);
    await db.prepare("DELETE FROM blobs WHERE key LIKE 'history:%' OR key LIKE 'usual:%'").run();
    const visit = (await (await api(new Request('http://localhost/api/live'), d)).json()) as Live;
    // The page read the share list alongside this visit, before the rebuild: it is told to ask again at once.
    expect(visit.more).toBe(true);
    const base = (await (await api(new Request('http://localhost/api/base'), d)).json()) as { history: Record<string, unknown[]> };
    expect(Object.keys(base.history).sort()).toEqual([...SIX].sort());
    expect(base.history['QNBK.QA'].length).toBeGreaterThan(190);
  });
  test('a visit with every history in place rebuilds nothing', async () => {
    await followSix();
    await fillHistory(d, 6);
    await putBlob(db, 'history:Qatar', '{"kept":[]}');
    await api(new Request('http://localhost/api/live'), d);
    expect(await blob(db, 'history:Qatar')).toBe('{"kept":[]}');
  });
  test('the daily job loads all that are missing', async () => {
    await followSix();
    const { dailyJob } = await import('../src/jobs.ts');
    await dailyJob(d);
    expect(await loaded()).toBe(6);
  });
});

describe('a rupee rate before the first daily job', () => {
  const visit = () => api(new Request('http://localhost/api/live'), d);
  test('the first visit gets one', async () => {
    await followSix();
    expect((await rates(db)).INR).toBeUndefined();
    await visit();
    expect((await rates(db)).INR?.rate).toBeGreaterThan(0);
  });
  test('when Yahoo does not answer, it is asked again an hour later, not on every visit', async () => {
    await followSix();
    y.edit(/INR/, 503);
    await visit();
    y.reset();
    await visit();
    expect(y.urls.some(u => u.includes('INR'))).toBe(false);
    time += HOUR;
    await visit();
    expect((await rates(db)).INR?.rate).toBeGreaterThan(0);
  });
  test('once there is one, visits leave it to the daily job', async () => {
    await followSix();
    await visit();
    y.reset();
    time += 2 * DAY;
    await visit();
    expect(y.urls.some(u => u.includes('INR'))).toBe(false);
  });
});
