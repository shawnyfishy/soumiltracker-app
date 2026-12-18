import { describe, expect, test } from 'vitest';
import { FeedDown, fetchChart, fetchDaily, fetchShares, parseChart, parseDaily, parseSpark } from '../src/feeds/yahoo.ts';
import { fetchFred, lastFred } from '../src/feeds/fred.ts';
import source from '../src/feeds/yahoo.ts?raw';
import { json, text } from './fixtures.ts';

const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

describe('today’s prices for many shares', () => {
  test('reads all 18 Qatar shares', async () => {
    const q = parseSpark(await json('spark-qatar-1d-5m.json'), 'Asia/Qatar');
    expect(q.size).toBe(18);
    expect(q.get('QNBK.QA')).toMatchObject({
      symbol: 'QNBK.QA', currency: 'QAR', price: 18.3, date: '2026-12-17', volume: 5431646, high: 18.72, low: 18.3,
    });
  });
  test('the line through the day is in time order, with the empty moments left out', async () => {
    const { points, first } = parseSpark(await json('spark-india-1d-5m.json'), 'Asia/Kolkata').get('RELIANCE.NS')!;
    expect(points.length).toBeGreaterThan(30);
    expect(points.every(([t, v], i) => Number.isFinite(v) && (!i || t > points[i - 1][0]))).toBe(true);
    expect(first).toBe(points[0][1]);
  });
  test('New York prices are dated in New York', async () => {
    const q = parseSpark(await json('spark-usa-1d-5m.json'), 'America/New_York');
    expect(q.size).toBe(15);
    expect(new Set([...q.values()].map(r => r.date))).toEqual(new Set(['2026-12-17']));
  });
  test('a share missing from the answer is missing from the result and the rest stay', async () => {
    const body = await json('spark-qatar-1d-5m.json');
    body.spark.result = body.spark.result.filter((r: any) => r.symbol !== 'QNBK.QA');
    const q = parseSpark(body, 'Asia/Qatar');
    expect(q.size).toBe(17);
    expect(q.has('QNBK.QA')).toBe(false);
  });
  test('a share that comes back damaged is left out and the rest stay', async () => {
    const body = await json('spark-qatar-1d-5m.json');
    body.spark.result[0].response[0].meta.regularMarketPrice = null;
    body.spark.result[1].response = [];
    expect(parseSpark(body, 'Asia/Qatar').size).toBe(16);
  });
  test('a share with no trades today still has its price, with an empty line', async () => {
    const body = await json('spark-qatar-1d-5m.json');
    const r = body.spark.result[0];
    delete r.response[0].timestamp;
    r.response[0].indicators.quote = [{}];
    expect(parseSpark(body, 'Asia/Qatar').get(r.symbol)).toMatchObject({ points: [], first: null });
  });
  test('on 17 December Yahoo sent Wednesday’s Qatar line with Thursday’s price, so Thursday has no line', async () => {
    // QNB's line ends at 18.68, Wednesday's close. Thursday closed at 18.30.
    expect(parseSpark(await json('spark-qatar-1d-5m.json'), 'Asia/Qatar').get('QNBK.QA')).toMatchObject({ price: 18.3, points: [], first: null });
    const { reading } = parseChart(await json('chart-qe-1d-5m.json'));
    expect(reading.points).toEqual([[Date.parse('2026-12-17T10:15Z'), 10436.54]]);
  });
  test('of a line left over from the day before, only today’s moments are kept', async () => {
    // Dubai on 18 December: Thursday's line, then one Friday moment at the close.
    const body = await json('spark-qatar-1d-5m.json');
    const r = body.spark.result[0].response[0], thursday = r.timestamp.at(-1) + 86400;
    r.timestamp.push(thursday);
    r.indicators.quote[0].close.push(18.4);
    expect(parseSpark(body, 'Asia/Qatar').get(r.meta.symbol)).toMatchObject({ points: [[thursday * 1000, 18.4]], first: 18.4 });
  });
  test.each([[{ spark: { result: [], error: null } }], [{ spark: { result: null, error: { code: 'x' } } }], [{}], [null]])(
    'an empty answer counts as Yahoo being down: %j', body => {
      expect(() => parseSpark(body, 'Asia/Qatar')).toThrow(FeedDown);
    });
});

test('reads daily closes for many shares', async () => {
  const bars = parseDaily(await json('spark-qatar-1mo-1d.json'), 'Asia/Qatar').get('QNBK.QA')!;
  expect(bars.at(-2)).toMatchObject({ date: '2026-12-16', close: expect.closeTo(18.68, 3), volume: null });
});

describe('one share or index in full', () => {
  test('reads a year of QNB, including the day Yahoo copied', async () => {
    const c = parseChart(await json('chart-QNBK.QA-1y-1d.json'));
    expect(c.bars.length).toBe(249);
    expect(c.bars.find(b => b.date === '2026-12-13')).toMatchObject({ volume: 0 });
    expect(c.reading.price).toBe(18.3);
  });
  test('undoes Yahoo’s rounding noise without losing a digit', async () => {
    const c = parseChart(await json('chart-QNBK.QA-1y-1d.json'));
    expect(c.bars.find(b => b.date === '2026-12-16')!.close).toBe(18.68); // sent as 18.68000030517578
    const n = parseChart(await json('chart-nifty-1d-5m.json')).reading.points.map(p => p[1]);
    expect(n.every(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)).toBe(true);
  });
  test('reads a split', async () => {
    expect(parseChart(await json('chart-NFLX-2y-1d-split.json')).splits).toEqual([{ date: '2025-11-17', ratio: 10 }]);
  });
  test('reads the real opening price of an index', async () => {
    const { reading } = parseChart(await json('chart-nifty-1d-5m.json'));
    expect(reading.first).toBeCloseTo(25596.2, 1);
    expect(reading).toMatchObject({ symbol: '^NSEI', price: 25660.25, date: '2026-12-17' });
  });
  test('keeps the gap at the start of Abu Dhabi’s day', async () => {
    const { reading } = parseChart(await json('chart-adx-1d-5m.json'));
    expect(reading.points[0][0]).toBeGreaterThan(Date.parse('2026-12-17T07:30Z'));
  });
});

describe('asking Yahoo', () => {
  test('45 shares make 3 requests of at most 20', async () => {
    const asked: number[] = [];
    const body = await json('spark-qatar-1d-5m.json');
    const f = (async (url: string) => {
      asked.push(new URL(url).searchParams.get('symbols')!.split(',').length);
      return Response.json(body);
    }) as unknown as typeof fetch;
    await fetchShares(Array.from({ length: 45 }, (_, i) => `S${i}.QA`), f, 'Asia/Qatar');
    expect(asked).toEqual([20, 20, 5]);
  });
  test('no shares make no request', async () => {
    const f = (async () => { throw new Error('should not be called'); }) as unknown as typeof fetch;
    expect((await fetchShares([], f, 'Asia/Qatar')).size).toBe(0);
    expect((await fetchDaily([], f, 'Asia/Qatar')).size).toBe(0);
  });
  test('index names are written safely in the address, and every request says what is asking', async () => {
    const seen: [string, string | null][] = [];
    const body = await json('chart-nifty-1d-5m.json');
    const f = (async (url: string, init?: RequestInit) => {
      seen.push([url, new Headers(init?.headers).get('User-Agent')]);
      return Response.json(body);
    }) as unknown as typeof fetch;
    await fetchChart('^NSEI', '1d', f);
    await fetchChart('^NSEI', '1y', f);
    expect(seen[0][0]).toContain('/chart/%5ENSEI?range=1d&interval=5m');
    expect(seen[1][0]).toContain('range=1y&interval=1d&events=split');
    expect(seen.every(s => s[1])).toBe(true);
  });
  test('a refusal says which source and why', async () => {
    const e = await fetchShares(['QNBK.QA'], answer({}, 429), 'Asia/Qatar').catch(e => e);
    expect(e).toBeInstanceOf(FeedDown);
    expect(e).toMatchObject({ source: 'Yahoo Finance', status: 429 });
  });
  test('no answer, or a web page instead of data, counts as down', async () => {
    const gone = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
    await expect(fetchShares(['QNBK.QA'], gone, 'Asia/Qatar')).rejects.toThrow(FeedDown);
    const page = (async () => new Response('<html>')) as typeof fetch;
    await expect(fetchChart('QNBK.QA', '1y', page)).rejects.toThrow(FeedDown);
  });
  test('gives up after 6 seconds', async () => {
    let signal: AbortSignal | null | undefined;
    const f = (async (_: string, init?: RequestInit) => { signal = init?.signal; return new Response('{}'); }) as unknown as typeof fetch;
    await fetchShares(['QNBK.QA'], f, 'Asia/Qatar').catch(() => {});
    expect(signal).toBeInstanceOf(AbortSignal);
  });
});

test('never reads the fields Yahoo gets wrong', () => {
  const code = source.replace(/\/\/.*$/gm, '');
  for (const field of ['chartPreviousClose', 'previousClose', 'regularMarketChangePercent', 'fulldayChange', 'currentTradingPeriod'])
    expect(code).not.toContain(field);
});

describe('the St. Louis Fed check', () => {
  const body = { observations: [{ date: '2026-12-17', value: '.' }, { date: '2026-12-16', value: '6974.08' }] };
  test('the saved file and the official address agree on 16 December', async () => {
    const line = (await text('fred-sp500.csv')).trimEnd().split('\n').at(-1)!;
    const last = lastFred(body);
    expect(last).toEqual({ date: '2026-12-16', close: 6974.08 }); // a dot means not published yet
    expect(line.trim()).toBe(`${last.date},${last.close}`);
  });
  test('asks with the key and gives up cleanly', async () => {
    expect(await fetchFred('k', answer(body))).toEqual({ date: '2026-12-16', close: 6974.08 });
    await expect(fetchFred('k', answer({}, 500))).rejects.toMatchObject({ source: 'St. Louis Fed', status: 500 });
    await expect(fetchFred('k', answer({ observations: [] }))).rejects.toThrow(FeedDown);
  });
});
