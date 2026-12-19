import type { Db } from '../src/db.ts';
import { beforeEach, describe, expect, test } from 'vitest';
import { INDEXES, marketOf, shortName, START } from '../src/list.ts';
import {
  blob, checks, claim, closesBefore, conditions, follow, followed, log, mark, newestChecks, putBlob, quotes, rates, rebuild, saveCloses, saveQuotes, saveRates,
  setStars, stars, unfollow, type QuoteRow,
} from '../src/store.ts';
import { counted, emptyDb } from './db.ts';

let db: Db;
beforeEach(async () => { db = await emptyDb(); });

const all = async (sql: string) => (await db.prepare(sql).all<any>()).results;
const close = (symbol: string, date: string, close: number, volume: number | null = 100) => ({ symbol, date, close, volume, source: 'Yahoo Finance' });
const share = (symbol: string) => START.find(s => s.symbol === symbol)!;

describe('the starting list', () => {
  test('is 65 shares and 8 indexes, with no symbol twice', () => {
    expect(START.length).toBe(65);
    expect(INDEXES.length).toBe(8);
    expect(new Set([...START, ...INDEXES].map(s => s.symbol)).size).toBe(73);
    expect(['Qatar', 'Dubai', 'India', 'USA'].map(m => START.filter(s => s.market === m).length)).toEqual([18, 16, 16, 15]);
  });
});

test.each([
  ['Aramex PJSC', 'Aramex'], ['Masraf Al Rayan (Q.P.S.C.)', 'Masraf Al Rayan'], ['The Coca-Cola Company', 'Coca-Cola'], ['Apple Inc.', 'Apple'],
  ['Coca-Cola FEMSA, S.A.B. de C.V.', 'Coca-Cola FEMSA'], ['JPMorgan Chase & Co.', 'JPMorgan Chase'], ['Tata Motors Limited', 'Tata Motors'], ['Company', 'Company'],
])('%s is called %s', (full, short) => expect(shortName(full)).toBe(short));

test.each([['QNBK.QA', 'DOH', 'Qatar'], ['M&M.NS', 'NSI', 'India'], ['KO', 'NYQ', 'USA'], ['BRK-B', 'NYQ', 'USA'], ['VOD.L', 'LSE', null], ['ABC', 'PNK', null]])(
  '%s on %s belongs to %s', (symbol, exchange, market) => expect(marketOf(symbol, exchange)).toBe(market));

describe('following shares', () => {
  test('a followed share comes back as it went in, in order, for its own market', async () => {
    await follow(db, share('QNBK.QA'));
    await follow(db, share('IQCD.QA'));
    await follow(db, share('EMAAR.AE'));
    expect((await followed(db, 'Qatar')).map(s => s.symbol)).toEqual(['QNBK.QA', 'IQCD.QA']);
    expect((await followed(db, 'Qatar'))[0]).toEqual({ ...share('QNBK.QA'), position: 0 });
  });
  test('following it again changes nothing', async () => {
    expect(await follow(db, share('QNBK.QA'))).toBe('added');
    expect(await follow(db, share('QNBK.QA'))).toBe('already');
    expect((await followed(db)).length).toBe(1);
  });
  test('the 41st share in a market is refused, and another market still has room', async () => {
    for (let i = 0; i < 40; i++) expect(await follow(db, { ...share('QNBK.QA'), symbol: `S${i}.QA` })).toBe('added');
    expect(await follow(db, share('QNBK.QA'))).toBe('full');
    expect((await followed(db, 'Qatar')).length).toBe(40);
    expect(await follow(db, share('EMAAR.AE'))).toBe('added');
  });
  test('two people adding the 40th share at once cannot make 41', async () => {
    for (let i = 0; i < 39; i++) await follow(db, { ...share('QNBK.QA'), symbol: `S${i}.QA` });
    const got = await Promise.all(['A.QA', 'B.QA'].map(symbol => follow(db, { ...share('QNBK.QA'), symbol })));
    expect(got.sort()).toEqual(['added', 'full']);
  });
  test('unfollowing keeps the closes and drops the star and the price', async () => {
    await follow(db, share('QNBK.QA'));
    await saveCloses(db, [close('QNBK.QA', '2026-12-16', 18.68)]);
    await setStars(db, ['QNBK.QA']);
    await saveQuotes(db, [quote()]);
    await unfollow(db, 'QNBK.QA');
    expect(await followed(db)).toEqual([]);
    expect(await stars(db)).toEqual([]);
    expect(await quotes(db)).toEqual([]);
    expect((await all('SELECT * FROM closes')).length).toBe(1);
  });
  test('indexes do not use up the 40 places', async () => {
    for (const i of INDEXES) await follow(db, i);
    for (let i = 0; i < 40; i++) expect(await follow(db, { ...share('AAPL'), symbol: `S${i}` })).toBe('added');
  });
});

describe('saving closes', () => {
  test('saving the same close twice leaves one row and logs nothing', async () => {
    expect(await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3)])).toBe(1);
    expect(await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3)])).toBe(0);
    expect((await all('SELECT * FROM closes')).length).toBe(1);
    expect(await checks(db, 10)).toEqual([]);
  });
  test('a later close for the same day replaces the first and is logged', async () => {
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3)]);
    expect(await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.32)])).toBe(1);
    expect((await all('SELECT close FROM closes'))).toEqual([{ close: 18.32 }]);
    expect((await checks(db, 10))[0]).toMatchObject({ ok: true, detail: 'QNBK.QA: the close for 2026-12-17 changed from 18.3 to 18.32' });
  });
  test('a whole history that changed, as after a split, is one line in the log', async () => {
    await saveCloses(db, [close('NFLX', '2025-11-13', 1150), close('NFLX', '2025-11-14', 1112)]);
    await saveCloses(db, [close('NFLX', '2025-11-13', 115), close('NFLX', '2025-11-14', 111.2)]);
    const rows = await checks(db, 10);
    expect(rows.length).toBe(1);
    expect(rows[0].detail).toBe('NFLX: the close for 2025-11-14 changed from 1112 to 111.2, and 1 older close changed too');
  });
  test('only the volume changing is saved without a log line', async () => {
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3, null)]);
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3, 5431646)]);
    expect(await all('SELECT volume FROM closes')).toEqual([{ volume: 5431646 }]);
    expect(await checks(db, 10)).toEqual([]);
  });
  test('a close without a volume does not wipe the volume we had', async () => {
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3, 5431646)]);
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3, null)]);
    expect(await all('SELECT volume FROM closes')).toEqual([{ volume: 5431646 }]);
  });
  test('saving 65 closes uses one database call', async () => {
    const c = counted(db);
    expect(await saveCloses(c.db, START.map(s => close(s.symbol, '2026-12-17', 10)))).toBe(65);
    expect(c.calls()).toBe(1);
  });
  test('nothing to save makes no call', async () => {
    const c = counted(db);
    await saveCloses(c.db, []);
    await saveQuotes(c.db, []);
    expect(c.calls()).toBe(0);
  });
  test('closesBefore gives the newest n before a date, oldest first', async () => {
    await saveCloses(db, [['2026-12-14', 1], ['2026-12-15', 2], ['2026-12-16', 3], ['2026-12-17', 4]].flatMap(
      ([d, v]) => [close('QNBK.QA', d as string, v as number), close('IQCD.QA', d as string, (v as number) * 10)]));
    const got = await closesBefore(db, ['QNBK.QA', 'IQCD.QA', 'NEW.QA'], '2026-12-17', 2);
    expect(got.get('QNBK.QA')).toEqual([{ date: '2026-12-15', close: 2, volume: 100 }, { date: '2026-12-16', close: 3, volume: 100 }]);
    expect(got.get('IQCD.QA')!.map(c => c.close)).toEqual([20, 30]);
    expect(got.get('NEW.QA')).toEqual([]);
  });
});

function quote(edit: Partial<QuoteRow> = {}): QuoteRow {
  return {
    symbol: 'QNBK.QA', session: '2026-12-17', price: 18.3, first: 18.86, high: 19, low: 18.3, volume: 5431646,
    points: [[1, 18.9], [2, 18.3]], asOf: 2, fetchedAt: 3, state: 'ok', reason: '', held: null, ...edit,
  };
}

/** What `quotes` gives back for a row: the line stays text, because the Worker only passes it on. */
const asRead = (q: QuoteRow, last: { date: string; close: number } | null = null) => ({ ...q, points: JSON.stringify(q.points), last });

describe('newest prices', () => {
  test('come back as they went in, and a newer one replaces the old', async () => {
    await saveQuotes(db, [quote()]);
    expect(await quotes(db)).toEqual([asRead(quote())]);
    const held = quote({ price: 18.4, first: null, state: 'checking', reason: 'why', held: { price: 30, at: 9 } });
    await saveQuotes(db, [held]);
    expect(await quotes(db)).toEqual([asRead(held)]);
  });
  test('each comes with the close before its own session', async () => {
    await saveQuotes(db, [quote(), quote({ symbol: 'IQCD.QA', session: '2026-12-16' })]);
    await saveCloses(db, ['QNBK.QA', 'IQCD.QA'].flatMap(s => [close(s, '2026-12-15', 1), close(s, '2026-12-16', 2), close(s, '2026-12-17', 3)]));
    expect((await quotes(db)).map(q => [q.symbol, q.last])).toEqual([['IQCD.QA', { date: '2026-12-15', close: 1 }], ['QNBK.QA', { date: '2026-12-16', close: 2 }]]);
  });
});

describe('claim', () => {
  test('gives true to only one of two calls at the same moment', async () => {
    const got = await Promise.all([1, 2, 3].map(() => claim(db, 'refresh:Qatar', 300_000, 1_000_000)));
    expect(got.filter(Boolean).length).toBe(1);
  });
  test('gives true again only once the time has passed', async () => {
    expect(await claim(db, 'refresh:Qatar', 300_000, 1_000_000)).toBe(true);
    expect(await claim(db, 'refresh:Qatar', 300_000, 1_299_999)).toBe(false);
    expect(await claim(db, 'refresh:Qatar', 300_000, 1_300_000)).toBe(true);
    expect(await claim(db, 'refresh:India', 300_000, 1_300_000)).toBe(true);
  });
});

describe('price history for the screens', () => {
  test('rebuild writes [date, close] pairs in date order, for followed shares of that market only', async () => {
    for (const s of ['QNBK.QA', 'IQCD.QA', 'EMAAR.AE']) await follow(db, share(s));
    await saveCloses(db, [close('QNBK.QA', '2026-12-17', 18.3), close('QNBK.QA', '2026-12-15', 18.96), close('QNBK.QA', '2026-12-16', 18.68),
      close('EMAAR.AE', '2026-12-17', 14.4), close('GONE.QA', '2026-12-17', 1)]);
    await rebuild(db, 'Qatar');
    expect(JSON.parse((await blob(db, 'history:Qatar'))!)).toEqual({
      'QNBK.QA': [['2026-12-15', 18.96], ['2026-12-16', 18.68], ['2026-12-17', 18.3]],
    });
  });
  test('it goes back 13 months and no further', async () => {
    await follow(db, share('QNBK.QA'));
    await saveCloses(db, [close('QNBK.QA', '2025-11-16', 1), close('QNBK.QA', '2025-11-17', 2), close('QNBK.QA', '2026-12-17', 3)]);
    await rebuild(db, 'Qatar');
    expect(JSON.parse((await blob(db, 'history:Qatar'))!)['QNBK.QA'].map((r: any) => r[1])).toEqual([2, 3]);
  });
  test('it also works out how many shares change hands on a usual day', async () => {
    await follow(db, share('QNBK.QA'));
    await saveCloses(db, [close('QNBK.QA', '2026-12-15', 1, 100), close('QNBK.QA', '2026-12-16', 2, 201), close('QNBK.QA', '2026-12-17', 3, null)]);
    await rebuild(db, 'Qatar');
    expect(await blob(db, 'usual:Qatar')).toBe('{"QNBK.QA":151}');
  });
  test('the usual day is the 63 sessions before the newest, leaving out days with no volume', async () => {
    await follow(db, share('QNBK.QA'));
    const days = Array.from({ length: 70 }, (_, k) => new Date(Date.UTC(2026, 9, 1) + k * 86_400_000).toISOString().slice(0, 10));
    await saveCloses(db, days.map((d, k) => close('QNBK.QA', d, 1, k === 69 ? 1_000_000 : k === 60 ? 0 : k < 6 ? 999_999 : 100)));
    await rebuild(db, 'Qatar');
    expect(await blob(db, 'usual:Qatar')).toBe('{"QNBK.QA":100}');
  });
  test('a market with nothing saved gives an empty list, not an error', async () => {
    await rebuild(db, 'Qatar');
    expect(await blob(db, 'history:Qatar')).toBe('{}');
  });
});

test('stars keep their order', async () => {
  for (const s of ['QNBK.QA', 'AAPL', 'EMAAR.AE']) await follow(db, share(s));
  await setStars(db, ['EMAAR.AE', 'AAPL', 'QNBK.QA']);
  expect(await stars(db)).toEqual(['EMAAR.AE', 'AAPL', 'QNBK.QA']);
  await setStars(db, ['AAPL']);
  expect(await stars(db)).toEqual(['AAPL']);
  await setStars(db, []);
  expect(await stars(db)).toEqual([]);
});
test('only followed shares can be starred', async () => {
  await follow(db, share('AAPL'));
  await setStars(db, ['AAPL', 'NOPE', 'AAPL']);
  expect(await stars(db)).toEqual(['AAPL']);
});

test('rates gives the newest rate of each currency', async () => {
  await saveRates(db, [{ currency: 'INR', date: '2026-12-16', rate: 0.0395 }, { currency: 'INR', date: '2026-12-17', rate: 0.0394 }, { currency: 'USD', date: '2026-12-17', rate: 3.64 }]);
  expect(await rates(db)).toEqual({ INR: { date: '2026-12-17', rate: 0.0394 }, USD: { date: '2026-12-17', rate: 3.64 } });
});

test('newestChecks gives the last line of each job', async () => {
  await log(db, 'live:Qatar', 'Yahoo Finance', false, 'a');
  await log(db, 'live:Qatar', 'Yahoo Finance', true, 'b');
  await log(db, 'daily', 'St. Louis Fed', true, 'c');
  await log(db, 'daily', 'Yahoo Finance', false, 'd');
  expect((await newestChecks(db, [['daily', 'St. Louis Fed'], ['daily', 'Yahoo Finance'], ['live:Qatar', 'Yahoo Finance'], ['never', 'ran']])).map(c => [c.job, c.source, c.ok, c.detail])).toEqual([
    ['daily', 'St. Louis Fed', true, 'c'], ['daily', 'Yahoo Finance', false, 'd'], ['live:Qatar', 'Yahoo Finance', true, 'b'],
  ]);
});

test('blobs and the log', async () => {
  expect(await blob(db, 'x')).toBeNull();
  await putBlob(db, 'x', '1');
  await putBlob(db, 'x', '2');
  expect(await blob(db, 'x')).toBe('2');
  await log(db, 'qatar', 'Yahoo Finance', false, 'first');
  await log(db, 'qatar', 'Yahoo Finance', true, 'second');
  expect((await checks(db, 1))[0]).toMatchObject({ job: 'qatar', source: 'Yahoo Finance', ok: true, detail: 'second', at: expect.any(Number) });
});

describe('marking a price', () => {
  const bad = { symbol: 'QNBK.QA', state: 'checking', reason: 'why', held: { price: 30, at: 9 }, at: 9, last: null } as const;
  test('changes its condition and leaves the price on screen alone', async () => {
    await saveQuotes(db, [quote()]);
    await mark(db, [bad]);
    expect(await quotes(db)).toEqual([asRead(quote({ state: 'checking', reason: 'why', held: { price: 30, at: 9 }, fetchedAt: 9 }))]);
    expect((await conditions(db, ['QNBK.QA', 'X'])).get('QNBK.QA')).toEqual({ session: '2026-12-17', state: 'checking', reason: 'why', held: { price: 30, at: 9 } });
  });
  test('shows the last saved close when there was no price yet', async () => {
    await mark(db, [{ ...bad, last: { date: '2026-12-16', close: 18.68, at: 5 } }]);
    expect(await quotes(db)).toEqual([asRead(quote({
      session: '2026-12-16', price: 18.68, first: null, high: null, low: null, volume: null, points: [], asOf: 5, fetchedAt: 9,
      state: 'checking', reason: 'why', held: { price: 30, at: 9 },
    }))]);
  });
  test('with neither a price nor a close there is nothing to show', async () => {
    await mark(db, [bad]);
    expect(await quotes(db)).toEqual([]);
  });
});
