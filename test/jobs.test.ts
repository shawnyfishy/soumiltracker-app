import type { Db } from '../src/db.ts';
import { beforeEach, describe, expect, test } from 'vitest';
import { closeJob, dailyJob, JOBS, loadHistory } from '../src/jobs.ts';
import { INDEXES, START } from '../src/list.ts';
import { checks, closesBefore, follow, quotes, rates, saveCloses, saveRates, unfollow } from '../src/store.ts';
import type { Deps } from '../src/prices.ts';
import { localDate, sessionOn } from '../src/calendar.ts';
import { SCHEDULE } from '../src/schedule.ts';
import type { Market } from '../src/types.ts';
import { counted, emptyDb } from './db.ts';
import { json } from './fixtures.ts';
import { fakeYahoo, inSpark, type Fake } from './yahoo-fake.ts';

let db: Db, y: Fake, time: number, d: Deps;
const at = (s: string) => { time = Date.parse(s); };
const find = (symbol: string) => [...START, ...INDEXES].find(i => i.symbol === symbol)!;
const row = async (symbol: string) => (await quotes(db)).find(q => q.symbol === symbol)!;
const closeOf = async (symbol: string, date = '2026-12-17') =>
  (await db.prepare('SELECT close FROM closes WHERE symbol = ?1 AND date = ?2').bind(symbol, date).first<number>('close'));
const count = async (date = '2026-12-17') => db.prepare('SELECT count(*) AS n FROM closes WHERE date = ?1').bind(date).first<number>('n');
const price = (p: number) => (r: any) => { r.meta.regularMarketPrice = p; };
const has = (symbol: string) => new RegExp(`spark.*interval=5m.*${symbol.replace('.', '\\.')}`);

/** Qatar with the closes of 16 December already saved, ten to twenty minutes after the close on the 17th. */
async function qatar() {
  for (const i of [...START, ...INDEXES].filter(i => i.market === 'Qatar')) await follow(db, i);
  const bars = (await json('spark-qatar-1mo-1d.json')).spark.result;
  await saveCloses(db, [
    ...bars.map((r: any) => ({ symbol: r.symbol, date: '2026-12-16', close: Number(r.response[0].indicators.quote[0].close.at(-2).toFixed(3)), volume: null, source: 'Yahoo Finance' })),
    { symbol: '^GNRI.QA', date: '2026-12-16', close: 10448.62, volume: null, source: 'Yahoo Finance' },
  ]);
  at('2026-12-17T10:40Z');
}

beforeEach(async () => {
  db = await emptyDb();
  y = fakeYahoo();
  d = { db, fetch: y.fetch, now: () => time, fredKey: 'k' };
});

describe('after the close', () => {
  beforeEach(qatar);

  test('Qatar on 17 December saves 18 shares and the index', async () => {
    await closeJob(d, ['Qatar']);
    expect(await count()).toBe(19);
    expect(await closeOf('QNBK.QA')).toBe(18.3);
    expect(await closeOf('^GNRI.QA')).toBe(10436.54);
    expect(await row('QNBK.QA')).toMatchObject({ session: '2026-12-17', price: 18.3, volume: 5431646, state: 'ok', reason: '', held: null, fetchedAt: time });
    expect((await checks(db, 5)).map(c => [c.job, c.ok, c.detail])).toEqual([['close:Qatar', true, '19 of 19 prices read']]);
    expect(await db.prepare("SELECT count(*) AS n FROM blobs WHERE key = 'history:Qatar'").first('n')).toBe(1);
  });
  test('running it twice leaves the same rows', async () => {
    await closeJob(d, ['Qatar']);
    const before = (await db.prepare('SELECT * FROM closes').all()).results;
    at('2026-12-17T12:40Z');
    await closeJob(d, ['Qatar']);
    expect((await db.prepare('SELECT * FROM closes').all()).results).toEqual(before);
  });
  test('on a holiday or a weekend it makes no request', async () => {
    at('2026-12-18T10:40Z'); // a Friday
    await closeJob(d, ['Qatar']);
    expect(y.urls).toEqual([]);
  });
  test('before the close it saves nothing, because the price is not final', async () => {
    at('2026-12-17T10:14Z');
    await closeJob(d, ['Qatar']);
    expect(y.urls).toEqual([]);
    expect(await count()).toBe(0);
  });
  test('one share missing still saves the others, keeps its old price and logs its name', async () => {
    await closeJob(d, ['Qatar']);
    await db.prepare("DELETE FROM closes WHERE date = '2026-12-17'").run();
    y.edit(/spark/, b => { b.spark.result = b.spark.result.filter((r: any) => r.symbol !== 'QNBK.QA'); return b; });
    await closeJob(d, ['Qatar']);
    expect(await count()).toBe(18);
    expect(await row('QNBK.QA')).toMatchObject({ price: 18.3, state: 'late', reason: 'Yahoo Finance sent no price' });
    expect((await checks(db, 1))[0]).toMatchObject({ ok: false, detail: '18 of 19 prices read. QNBK.QA: Yahoo Finance sent no price' });
  });
  test('Yahoo down leaves prices unchanged and says so in the log', async () => {
    await closeJob(d, ['Qatar']);
    const before = await quotes(db);
    y.edit(/yahoo/, 429);
    at('2026-12-17T12:40Z');
    await closeJob(d, ['Qatar']);
    expect(await quotes(db)).toEqual(before);
    expect((await checks(db, 1))[0]).toMatchObject({ source: 'Yahoo Finance', ok: false, detail: 'Yahoo Finance is not responding (429)' });
  });
  test('the index failing does not stop the shares', async () => {
    y.edit(/GNRI/, b => (b?.chart ? null : b));
    await closeJob(d, ['Qatar']);
    expect(await count()).toBe(18);
    expect((await checks(db, 1))[0]).toMatchObject({ ok: false, detail: expect.stringContaining('Yahoo Finance is not responding (404)') });
  });
  test('a share that has not traded today keeps yesterday’s date and is not saved as a close', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', r => { r.meta.regularMarketTime = Date.parse('2026-12-16T10:14Z') / 1000; r.meta.regularMarketPrice = 18.68; }));
    await closeJob(d, ['Qatar']);
    expect(await closeOf('QNBK.QA')).toBeNull();
    expect(await row('QNBK.QA')).toMatchObject({ session: '2026-12-16', price: 18.68, state: 'late', reason: 'The newest price is from 2026-12-16' });
    expect((await checks(db, 1))[0].ok).toBe(true); // quiet shares are normal in the Gulf
  });
  test('each job stays at or under 50 requests and 50 database calls with 40 shares', async () => {
    for (const i of [...START, ...INDEXES].filter(i => i.market === 'Dubai' || i.market === 'Abu Dhabi')) await follow(db, i);
    for (let i = 18; i < 40; i++) await follow(db, { ...find('QNBK.QA'), symbol: `S${i}.QA` });
    for (let i = 16; i < 40; i++) await follow(db, { ...find('EMAAR.AE'), symbol: `S${i}.AE` });
    at('2026-12-17T11:20Z');
    y.edit(/interval=1d/, b => { for (const r of b?.spark?.result ?? []) r.response[0].indicators.quote[0].close = r.response[0].indicators.quote[0].close.map((v: number) => v * 1.5); return b; });
    const c = counted(db);
    await closeJob({ ...d, db: c.db }, ['Qatar', 'Dubai', 'Abu Dhabi']);
    expect(y.urls.length).toBeGreaterThan(6);
    expect(y.urls.length).toBeLessThanOrEqual(50);
    expect(c.calls()).toBeLessThanOrEqual(50);
  });
});

describe('a price that looks wrong', () => {
  beforeEach(qatar);
  const jump = 18.68 * 1.3;

  test('is held, the old price stays, and no close is saved', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', price(jump)));
    await closeJob(d, ['Qatar']);
    expect(await closeOf('QNBK.QA')).toBeNull();
    expect(await row('QNBK.QA')).toMatchObject({ session: '2026-12-16', price: 18.68, state: 'checking', held: { price: jump, at: time } });
  });
  test('is saved when the second run agrees', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', price(jump)));
    await closeJob(d, ['Qatar']);
    at('2026-12-17T12:40Z');
    await closeJob(d, ['Qatar']);
    expect(await closeOf('QNBK.QA')).toBe(jump);
    expect(await row('QNBK.QA')).toMatchObject({ price: jump, state: 'ok', held: null, reason: expect.stringContaining('unusually large') });
  });
  test('reading it again too soon does not restart the wait', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', price(jump)));
    await closeJob(d, ['Qatar']);
    const first = time;
    at('2026-12-17T10:43Z');
    await closeJob(d, ['Qatar']);
    expect((await row('QNBK.QA')).held).toEqual({ price: jump, at: first });
  });
  test('held on one day and silent the next day stays held', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', price(jump)));
    await closeJob(d, ['Qatar']);
    at('2026-12-21T10:40Z'); // Yahoo still sends the price of the 17th
    await closeJob(d, ['Qatar']);
    expect(await row('QNBK.QA')).toMatchObject({ price: 18.68, state: 'checking' });
  });
  test('when Yahoo’s last close differs from ours, the price is held', async () => {
    await saveCloses(db, [{ symbol: 'QNBK.QA', date: '2026-12-16', close: 18.72, volume: null, source: 'Yahoo Finance' }]);
    await closeJob(d, ['Qatar']);
    expect(await closeOf('QNBK.QA')).toBeNull();
    expect(await row('QNBK.QA')).toMatchObject({ price: 18.72, state: 'checking', reason: 'Yahoo changed its last close', held: { price: 18.3, at: time } });
  });
  test('if Yahoo still says the same two hours later, its corrected close is taken and logged', async () => {
    await saveCloses(db, [{ symbol: 'QNBK.QA', date: '2026-12-16', close: 18.72, volume: null, source: 'Yahoo Finance' }]);
    await closeJob(d, ['Qatar']);
    at('2026-12-17T12:40Z');
    await closeJob(d, ['Qatar']);
    expect(await closeOf('QNBK.QA', '2026-12-16')).toBe(18.68);
    expect(await closeOf('QNBK.QA')).toBe(18.3);
    expect(await row('QNBK.QA')).toMatchObject({ price: 18.3, state: 'ok' });
    expect((await checks(db, 5)).map(c => c.detail)).toContain('QNBK.QA: the close for 2026-12-16 changed from 18.72 to 18.68');
  });
  test('the wrong currency is never shown', async () => {
    y.edit(has('QNBK.QA'), inSpark('QNBK.QA', r => { r.meta.currency = 'USD'; }));
    await closeJob(d, ['Qatar']);
    expect(await row('QNBK.QA')).toMatchObject({ price: 18.68, session: '2026-12-16', state: 'wrong' });
    expect(await closeOf('QNBK.QA')).toBeNull();
  });
});

describe('a share split', () => {
  // Netflix split ten for one on 17 November 2025. This replays that day.
  beforeEach(async () => {
    await follow(db, find('NFLX'));
    await saveCloses(db, [['2025-11-13', 1154.23], ['2025-11-14', 1112.17]].map(([date, close]) => ({ symbol: 'NFLX', date: date as string, close: close as number, volume: 1, source: 'Yahoo Finance' })));
    at('2025-11-17T21:30Z');
    y.edit(has('NFLX'), inSpark('NFLX', r => { r.meta.regularMarketTime = Date.parse('2025-11-17T21:00Z') / 1000; r.meta.regularMarketPrice = 110.29; }));
    y.edit(/chart\/NFLX/, b => {
      const r = b.chart.result[0], n = r.timestamp.findIndex((t: number) => t > Date.parse('2025-11-18') / 1000);
      r.timestamp = r.timestamp.slice(0, n);
      for (const k of Object.keys(r.indicators.quote[0])) r.indicators.quote[0][k] = r.indicators.quote[0][k].slice(0, n);
      return b;
    });
  });
  test('reloads the full history and the price is not held', async () => {
    await closeJob(d, ['USA']);
    expect(await row('NFLX')).toMatchObject({ price: 110.29, state: 'ok', reason: '' });
    const [before] = (await closesBefore(db, ['NFLX'], '2025-11-17', 1)).get('NFLX')!;
    expect(before).toMatchObject({ date: '2025-11-14', close: expect.closeTo(111.217, 3) });
    expect(await db.prepare('SELECT max(close) AS c FROM closes').first<number>('c')).toBeLessThan(140);
  });
  test('is held if Yahoo has not adjusted its history yet, even at the second reading', async () => {
    y.edit(/chart\/NFLX/, b => {
      const q = b.chart.result[0].indicators.quote[0];
      q.close = q.close.map((v: number, i: number) => (i < q.close.length - 1 ? v * 10 : v));
      return b;
    });
    for (const t of ['2025-11-17T21:30Z', '2025-11-17T23:30Z']) { at(t); await closeJob(d, ['USA']); }
    expect(await row('NFLX')).toMatchObject({ price: 1112.17, session: '2025-11-14', state: 'checking', reason: 'A share split is being checked' });
    expect(await closeOf('NFLX', '2025-11-17')).toBeNull();
  });
});

describe('loading a year of history', () => {
  test('leaves out copied days and the session still trading', async () => {
    at('2026-12-17T09:00Z'); // Doha midday, Qatar open
    await follow(db, find('QNBK.QA'));
    expect(await loadHistory(d, find('QNBK.QA'))).toBe(243);
    expect(await closeOf('QNBK.QA')).toBeNull();
    expect(await closeOf('QNBK.QA', '2026-12-13')).toBeNull();
    expect(await closeOf('QNBK.QA', '2026-12-16')).toBe(18.68);
  });
  test('includes today once the market has closed', async () => {
    at('2026-12-17T10:40Z');
    expect(await loadHistory(d, find('QNBK.QA'))).toBe(244);
  });
});

describe('the daily check', () => {
  beforeEach(() => at('2026-12-17T04:00Z'));
  const spx = async (close: number, date = '2026-12-16') => {
    await follow(db, find('^GSPC'));
    await saveCloses(db, [{ symbol: '^GSPC', date, close, volume: null, source: 'Yahoo Finance' }]);
  };

  test('saves riyals for one unit of each currency', async () => {
    await dailyJob(d);
    const r = await rates(db);
    expect(r.USD.rate).toBe(3.64); // fixed by Qatar Central Bank
    expect(r.AED.rate).toBeCloseTo(0.99115, 5); // 3.64 / 3.6725, both fixed
    expect(r.INR).toEqual({ date: '2026-12-17', rate: expect.closeTo(0.039444, 6) }); // 3.64 / 92.283
  });
  test('a rupee rate more than 5% from the last one is held', async () => {
    await saveRates(db, [{ currency: 'INR', date: '2026-12-16', rate: 0.0374 }]);
    await dailyJob(d);
    expect((await rates(db)).INR).toEqual({ date: '2026-12-16', rate: 0.0374 });
    expect((await checks(db, 9)).find(c => c.source === 'Yahoo Finance')).toMatchObject({ ok: false, detail: expect.stringContaining('5%') });
  });
  test('FRED within 0.1% logs a pass', async () => {
    await spx(6974.08);
    await dailyJob(d);
    expect((await checks(db, 9)).find(c => c.source === 'St. Louis Fed')).toMatchObject({ ok: true, detail: 'S&P 500 close for 2026-12-16 matches: 6974.08' });
  });
  test('FRED 0.2% away logs a mismatch, and the last close both agree on is shown', async () => {
    await spx(6893.46, '2026-12-15');
    await spx(6988.5);
    await db.prepare(`INSERT INTO quotes VALUES ('^GSPC', '2026-12-16', 6988.5, 1, 1, 1, 1, '[]', 5, 5, 'ok', '', NULL)`).run();
    await dailyJob(d);
    expect((await checks(db, 9)).find(c => c.source === 'St. Louis Fed')).toMatchObject({ ok: false, detail: 'S&P 500 close for 2026-12-16 differs: 6988.5 here, 6974.08 at the St. Louis Fed' });
    expect(await row('^GSPC')).toMatchObject({ session: '2026-12-15', price: 6893.46, state: 'checking', reason: 'Two sources disagree' });
    expect(await closeOf('^GSPC', '2026-12-16')).toBeNull();
  });
  test('with no earlier close to fall back on, the price stays but says the sources disagree', async () => {
    await spx(6988.5);
    await db.prepare(`INSERT INTO quotes VALUES ('^GSPC', '2026-12-16', 6988.5, 1, 1, 1, 1, '[]', 5, 5, 'ok', '', NULL)`).run();
    await dailyJob(d);
    expect(await row('^GSPC')).toMatchObject({ price: 6988.5, state: 'checking', reason: 'Two sources disagree' });
  });
  test('a newer price than the one in doubt stays on screen', async () => {
    await spx(6988.5);
    await db.prepare(`INSERT INTO quotes VALUES ('^GSPC', '2026-12-17', 7100, 1, 1, 1, 1, '[]', 5, 5, 'ok', '', NULL)`).run();
    await dailyJob(d);
    expect(await row('^GSPC')).toMatchObject({ price: 7100, state: 'ok' });
  });
  test('a day FRED has not published yet is not a failure', async () => {
    await spx(7144.73, '2026-12-17');
    await dailyJob(d);
    expect((await checks(db, 9)).find(c => c.source === 'St. Louis Fed')).toMatchObject({ ok: true, detail: 'Nothing new to compare. The newest figure there is for 2026-12-16' });
  });
  test('without a key the check is skipped, not failed', async () => {
    await dailyJob({ ...d, fredKey: undefined });
    expect((await checks(db, 9)).some(c => c.source === 'St. Louis Fed')).toBe(false);
    expect(y.urls.some(u => u.includes('stlouisfed'))).toBe(false);
  });
  test('one source failing does not stop the others, and old log lines are cleared', async () => {
    await db.prepare("INSERT INTO checks (at, job, source, ok, detail) VALUES (1, 'x', 'x', 1, 'old')").run();
    y.edit(/yahoo/, 500);
    await spx(6974.08);
    await dailyJob(d);
    const L = await checks(db, 9);
    // Both Yahoo steps fail: the rupee rate, and the year of closes for shares that have only recent ones.
    expect(L.map(c => [c.source, c.ok]).sort()).toEqual([['Data Dubai', true], ['St. Louis Fed', true], ['Yahoo Finance', false], ['Yahoo Finance', false]]);
    expect(L.filter(c => c.source === 'Yahoo Finance').map(c => c.detail.slice(0, 24)).sort()).toEqual(['No year of closes came b', 'Yahoo Finance is not res']);
    expect(L.some(c => c.detail === 'old')).toBe(false);
    expect((await rates(db)).AED.rate).toBeCloseTo(0.99115, 5);
  });
});

describe('the timed jobs', () => {
  const OF: Record<keyof typeof JOBS, Market[]> = { india: ['India'], qatar: ['Qatar'], uae: ['Dubai', 'Abu Dhabi'], usa: ['USA'], daily: [] };
  const HOUR = 3_600_000, DAY = 24 * HOUR;
  const onDay = (days: string, d: number) => days === '*' || (d >= +days[0] && d <= +days[2]);
  /** When each run can happen in the week from monday: Vercel's free plan runs it anywhere in the hour. */
  const runs = (monday: string) => SCHEDULE.flatMap(({ schedule, job, path }) => {
    const [min, hour, , , days] = schedule.split(' ');
    return Array.from({ length: 7 }, (_, k) => Date.parse(monday + 'T00:00Z') + k * DAY)
      .filter(day => onDay(days, new Date(day).getUTCDay()))
      .map(day => ({ job, path, start: day + +hour * HOUR + +min * 60_000, end: day + +hour * HOUR + +min * 60_000 + HOUR - 1 }));
  });

  test('ten, two for each job, each on its own address', () => {
    expect(SCHEDULE.length).toBe(10);
    expect(Object.keys(JOBS).sort()).toEqual(Object.keys(OF).sort());
    for (const job of Object.keys(JOBS)) expect(SCHEDULE.filter(s => s.job === job).map(s => s.path)).toEqual([`/api/jobs/${job}/1`, `/api/jobs/${job}/2`]);
  });
  test('each runs at most once a day, written the way Vercel\'s free plan accepts', () => {
    for (const { schedule } of SCHEDULE) expect(schedule).toMatch(/^\d{1,2} \d{1,2} \* \* (\*|[0-6]-[0-6])$/);
  });
  test.each(['2027-01-11', '2027-07-12'])('in the week of %s each close job runs on trading days only, after the price settles, before the day ends', monday => {
    for (const r of runs(monday)) for (const m of OF[r.job]) {
      const session = sessionOn(m, localDate(m, r.start)), what = `${r.path} ${m} ${new Date(r.start).toISOString()}`;
      expect(session, what).not.toBeNull();
      expect(r.start, what).toBeGreaterThanOrEqual(session!.close + 20 * 60_000);
      expect(localDate(m, r.end), what).toBe(session!.date);
    }
  });
  test.each(['2027-01-11', '2027-07-12'])('in the week of %s every trading day gets both runs of its job', monday => {
    for (const [job, markets] of Object.entries(OF)) for (const m of markets) for (let k = 0; k < 7; k++) {
      const date = new Date(Date.parse(monday) + k * DAY).toISOString().slice(0, 10);
      if (!sessionOn(m, date)) continue;
      expect(runs(monday).filter(r => r.job === job && localDate(m, r.start) === date).length, `${m} ${date}`).toBe(2);
    }
  });
  test('the daily job runs every day, twice', () => {
    expect(runs('2027-01-11').filter(r => r.job === 'daily').length).toBe(14);
  });
});

test('a share no longer followed is not asked for', async () => {
  await qatar();
  await unfollow(db, 'QNBK.QA');
  await closeJob(d, ['Qatar']);
  expect(y.urls.some(u => u.includes('QNBK'))).toBe(false);
});
