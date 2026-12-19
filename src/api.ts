import { lastSession } from './calendar.ts';
import { FeedDown, fetchChart, searchShares } from './feeds/yahoo.ts';
import { fillHistory, fillRate, healHistory, loadHistory, PER_VISIT_HISTORY } from './jobs.ts';
import { codeOf, CURRENCY, marketOf, shortName } from './list.ts';
import { refresh } from './live.ts';
import { readMarket, type Deps } from './prices.ts';
import { change } from './rules.ts';
import { sources, type SourceRow } from './sources.ts';
import { follow, followed, MOST_PER_MARKET, quotes, rates, rebuild, setStars, stars, texts, unfollow, type QuoteRow } from './store.ts';
import type { Instrument, Market } from './types.ts';

export type Rates = { USD: number; AED: number; INR: number | null; date: string | null };
/** What rarely changes: the list, a year of closes, rates and property. */
export type Base = {
  shares: Instrument[];
  history: Record<string, [date: string, close: number][]>;
  /** Shares traded on an average day. */
  usual: Record<string, number>;
  rates: Rates;
  property: { dubai: any; india: any; abuDhabi: any };
};
export type LiveQuote = QuoteRow & { last: { date: string; close: number } | null; pct: number | null; since: string | null };
/** What changes through the day. */
export type Live = {
  now: number;
  /** More markets are waiting to be read, so ask again at once. */
  more: boolean;
  quotes: Record<string, LiveQuote>; stars: string[]; sources: SourceRow[];
};

/** Something he can act on, in words that go straight to the screen. */
class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const json = (body: string, headers: Record<string, string> = {}, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', ...headers } });
const joined = (parts: Iterable<string>) => '{' + [...parts].map(p => p.slice(1, -1)).filter(Boolean).join(',') + '}';

/** Puts saved texts side by side without reading them, so a year of 65 shares costs almost no work per visit. */
async function base(req: Request, { db }: Deps): Promise<Response> {
  const [shares, history, usual, property, r] = await Promise.all([followed(db), texts(db, 'history'), texts(db, 'usual'), texts(db, 'property'), rates(db)]);
  const money: Rates = { USD: r.USD?.rate ?? 3.64, AED: r.AED?.rate ?? 3.64 / 3.6725, INR: r.INR?.rate ?? null, date: r.INR?.date ?? null };
  const body = `{"shares":${JSON.stringify(shares)},"history":${joined(history.values())},"usual":${joined(usual.values())},"rates":${JSON.stringify(money)},` +
    `"property":{"dubai":${property.get('dubai') ?? null},"india":${property.get('india') ?? null},"abuDhabi":${property.get('abuDhabi') ?? null}}}`;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body)));
  const ETag = `"${[...hash.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('')}"`, headers = { ETag, 'Cache-Control': 'private, no-cache' };
  if (req.headers.get('If-None-Match')?.replace(/^W\//, '') === ETag) return new Response(null, { status: 304, headers });
  return json(body, headers);
}

async function live(d: Deps): Promise<Response> {
  // Prices first. Then, while some shares have no history yet (the first days after launch), a few more.
  await fillRate(d);
  const healed = await healHistory(d);
  const more = (await refresh(d)) || (await fillHistory(d, PER_VISIT_HISTORY)) || healed;
  const [list, shares, starred] = await Promise.all([quotes(d.db), followed(d.db), stars(d.db)]);
  const market = new Map(shares.map(i => [i.symbol, i.market])), from = await sources(d, list, market);
  const rows = list.filter(q => market.has(q.symbol)).map(({ points, ...q }) => {
    const m = market.get(q.symbol)!, silent = from.silentSince[m];
    const late = q.state === 'ok' && silent !== undefined && q.fetchedAt < silent ? { state: 'late', reason: 'Yahoo Finance is not responding' } : {};
    const c = change(q.price, q.last ? [{ ...q.last, volume: null }] : [], m, q.session);
    return `${JSON.stringify(q.symbol)}:${JSON.stringify({ ...q, ...late, ...c }).slice(0, -1)},"points":${points}}`;
  });
  return json(`{"now":${d.now()},"more":${more},"quotes":{${rows.join(',')}},"stars":${JSON.stringify(starred)},"sources":${JSON.stringify(from.rows)}}`);
}

async function find(q: string, { db, fetch }: Deps): Promise<Response> {
  if (q.length < 2) return json('[]');
  const have = new Set((await followed(db)).map(i => i.symbol)), found = await searchShares(q.slice(0, 60), fetch);
  return json(JSON.stringify(found.map(r => ({ symbol: r.symbol, code: codeOf(r.symbol), name: shortName(r.name), market: marketOf(r.symbol, r.exchange) }))
    .filter(r => r.market && !have.has(r.symbol)).slice(0, 6)));
}

async function body(req: Request): Promise<any> {
  const text = await req.text();
  try {
    if (text.length < 10_000) return JSON.parse(text);
  } catch { /* said below */ }
  throw new Refused(400, 'That request could not be read');
}

const full = (m: Market) => new Refused(409, `${m} is full at ${MOST_PER_MARKET} shares`);

async function add(symbol: unknown, d: Deps): Promise<Response> {
  if (typeof symbol !== 'string' || !/^[A-Z0-9][A-Z0-9&.-]{0,19}$/.test(symbol)) throw new Refused(400, 'That is not a share symbol');
  const guess = marketOf(symbol, 'NYQ'); // the ending decides; whether it really trades in New York is checked below
  const only = new Refused(400, 'Only shares from Qatar, Dubai, India and the USA can be followed');
  if (!guess) throw only;
  if ((await followed(d.db, guess)).filter(i => i.kind === 'share' && i.symbol !== symbol).length >= MOST_PER_MARKET) throw full(guess);

  const chart = await fetchChart(symbol, '1y', d.fetch).catch(e => {
    throw e instanceof FeedDown && e.status === 404 ? new Refused(404, `${symbol} was not found`) : e;
  });
  const market = marketOf(chart.reading.symbol, chart.exchange);
  if (chart.reading.symbol !== symbol || chart.type !== 'EQUITY' || !market || chart.reading.currency !== CURRENCY[market]) throw only;
  const i: Instrument = {
    symbol, code: codeOf(symbol), name: shortName(chart.name), fullName: chart.name, market, currency: CURRENCY[market], kind: 'share', position: 0,
  };
  if (await follow(d.db, i) === 'full') throw full(market);
  await loadHistory(d, i, chart);
  await readMarket(d, market, lastSession(market, d.now()), false, symbol);
  return json(JSON.stringify({ symbol, name: i.name, market }));
}

async function remove(symbol: string, { db }: Deps): Promise<Response> {
  const i = (await followed(db)).find(i => i.symbol === symbol && i.kind === 'share');
  if (!i) throw new Refused(404, 'That share is not on the list');
  await unfollow(db, symbol);
  await rebuild(db, i.market);
  return json('{}');
}

async function star(list: unknown, { db }: Deps): Promise<Response> {
  if (!Array.isArray(list) || list.length > 200 || !list.every(s => typeof s === 'string')) throw new Refused(400, 'That is not a list of shares');
  await setStars(db, list);
  return json('{}');
}

/** Every address under /api. The caller has already checked who is asking. */
export async function api(req: Request, d: Deps): Promise<Response> {
  const url = new URL(req.url), path = url.pathname, route = `${req.method} ${path}`;
  try {
    if (route === 'GET /api/base') return await base(req, d);
    if (route === 'GET /api/live') return await live(d);
    if (route === 'GET /api/find') return await find((url.searchParams.get('q') ?? '').trim(), d);
    if (route === 'POST /api/shares') return await add((await body(req))?.symbol, d);
    if (route === 'PUT /api/stars') return await star(await body(req), d);
    if (req.method === 'DELETE' && path.startsWith('/api/shares/')) return await remove(decodeURIComponent(path.slice(12)), d);
    throw new Refused(404, 'There is nothing here');
  } catch (e) {
    if (e instanceof Refused) return json(JSON.stringify({ error: e.message }), {}, e.status);
    if (e instanceof FeedDown) return json(JSON.stringify({ error: 'Prices could not be reached. Try again in a minute.' }), {}, 502);
    throw e;
  }
}
