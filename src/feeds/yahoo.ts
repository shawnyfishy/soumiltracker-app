import { dateIn } from '../calendar.ts';
import { FeedDown, get } from './http.ts';

export { FeedDown };

/** One past day as Yahoo sends it, before any checking. */
export type RawBar = { date: string; close: number | null; volume: number | null };

/** One price as Yahoo sends it, before any checking. Times are UTC milliseconds. */
export type Reading = {
  symbol: string; currency: string; price: number; asOf: number;
  /** The exchange's own date for `asOf`. */
  date: string;
  volume: number | null; first: number | null; high: number | null; low: number | null;
  points: [number, number][];
};
export type Chart = {
  name: string; type: string; exchange: string;
  reading: Reading;
  bars: RawBar[]; splits: { date: string; ratio: number }[];
};

const SOURCE = 'Yahoo Finance';
const HOST = 'https://query1.finance.yahoo.com';
const PER_REQUEST = 20; // Yahoo refuses 21

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const orNull = (v: unknown) => (isNumber(v) ? v : null);

/** Yahoo stores 18.68 as 18.68000030517578. This finds the shortest number that means the same thing to Yahoo. */
function tidy(v: number): number {
  if (Math.fround(v) !== v) return v;
  for (let digits = 6; digits <= 9; digits++) {
    const short = Number(v.toPrecision(digits));
    if (Math.fround(short) === v) return short;
  }
  return v;
}

function read(body: any, zone?: string): Reading | null {
  const m = body?.meta;
  if (!m || !isNumber(m.regularMarketPrice) || !isNumber(m.regularMarketTime) || typeof m.symbol !== 'string') return null;
  const quote = body.indicators?.quote?.[0] ?? {}, times: number[] = body.timestamp ?? [];
  const where = zone ?? m.exchangeTimezoneName, date = dateIn(where, m.regularMarketTime * 1000);
  // Only moments from the price's own day. Yahoo can date a Dubai price Friday and send Thursday's line.
  const today = times.map((_, i) => i).filter(i => dateIn(where, times[i] * 1000) === date);
  const points: [number, number][] = [];
  for (const i of today) if (isNumber(quote.close?.[i])) points.push([times[i] * 1000, tidy(quote.close[i])]);
  const open = today.map(i => quote.open?.[i]).find(isNumber);
  return {
    symbol: m.symbol, currency: m.currency, price: tidy(m.regularMarketPrice), asOf: m.regularMarketTime * 1000,
    date,
    volume: orNull(m.regularMarketVolume), high: orNull(m.regularMarketDayHigh), low: orNull(m.regularMarketDayLow),
    first: open === undefined ? points[0]?.[1] ?? null : tidy(open), points,
  };
}

function daily(body: any, zone: string): RawBar[] {
  const quote = body.indicators?.quote?.[0] ?? {};
  return (body.timestamp ?? []).map((t: number, i: number) => ({
    date: dateIn(zone, t * 1000),
    close: isNumber(quote.close?.[i]) ? tidy(quote.close[i]) : null,
    volume: orNull(quote.volume?.[i]),
  }));
}

function sparkRows(body: any): [string, any][] {
  const rows = body?.spark?.result;
  if (!Array.isArray(rows) || !rows.length) throw new FeedDown(SOURCE, 200);
  return rows.filter(r => r?.symbol && r.response?.[0]).map(r => [r.symbol, r.response[0]]);
}

/** Today's price and line for many shares. Shares Yahoo leaves out, or sends damaged, are simply absent. */
export function parseSpark(body: unknown, zone: string): Map<string, Reading> {
  const out = new Map<string, Reading>();
  for (const [symbol, r] of sparkRows(body)) {
    const reading = read(r, zone);
    if (reading) out.set(symbol, reading);
  }
  return out;
}

/** Recent daily closes for many shares. This answer never carries a volume. */
export function parseDaily(body: unknown, zone: string): Map<string, RawBar[]> {
  return new Map(sparkRows(body).map(([symbol, r]) => [symbol, daily(r, zone)]));
}

/** One share or index in full: today's line, or past days with volumes and splits. */
export function parseChart(body: unknown): Chart {
  const r = (body as any)?.chart?.result?.[0], reading = r && read(r);
  if (!reading) throw new FeedDown(SOURCE, 200);
  const zone: string = r.meta.exchangeTimezoneName;
  return {
    name: r.meta.longName ?? r.meta.shortName ?? reading.symbol, type: r.meta.instrumentType, exchange: r.meta.exchangeName,
    reading,
    bars: daily(r, zone),
    splits: Object.values<any>(r.events?.splits ?? {}).map(s => ({ date: dateIn(zone, s.date * 1000), ratio: s.numerator / s.denominator })),
  };
}

async function many<T>(symbols: string[], query: string, parse: (body: unknown, zone: string) => Map<string, T>, f: typeof fetch, zone: string) {
  const groups: string[][] = [];
  for (let i = 0; i < symbols.length; i += PER_REQUEST) groups.push(symbols.slice(i, i + PER_REQUEST));
  const answers = await Promise.all(groups.map(async g =>
    parse(await get(SOURCE, `${HOST}/v7/finance/spark?${query}&symbols=${g.map(encodeURIComponent).join(',')}`, f), zone)));
  return new Map(answers.flatMap(a => [...a]));
}

/** Dates are read in `zone`, so all symbols must belong to one market. */
export const fetchShares = (symbols: string[], f: typeof fetch, zone: string) => many(symbols, 'range=1d&interval=5m', parseSpark, f, zone);
export const fetchDaily = (symbols: string[], f: typeof fetch, zone: string) => many(symbols, 'range=5d&interval=1d', parseDaily, f, zone);

export async function fetchChart(symbol: string, range: '1d' | '1y', f: typeof fetch): Promise<Chart> {
  const query = range === '1d' ? 'range=1d&interval=5m' : 'range=1y&interval=1d&events=split';
  return parseChart(await get(SOURCE, `${HOST}/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`, f));
}

/** Shares that match the words, as Yahoo orders them. `exchange` is Yahoo's own code for it. */
export async function searchShares(q: string, f: typeof fetch): Promise<{ symbol: string; name: string; exchange: string }[]> {
  const body: any = await get(SOURCE, `${HOST}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0&listsCount=0`, f);
  if (!Array.isArray(body?.quotes)) throw new FeedDown(SOURCE, 200);
  return body.quotes.filter((r: any) => r?.quoteType === 'EQUITY' && r.symbol)
    .map((r: any) => ({ symbol: r.symbol, name: r.longname ?? r.shortname ?? r.symbol, exchange: r.exchange }));
}
