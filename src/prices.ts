import type { Db } from './db.ts';
import { sessionOn, zoneOf } from './calendar.ts';
import { FeedDown, fetchChart, fetchDaily, fetchShares, type RawBar, type Reading } from './feeds/yahoo.ts';
import { cleanBars, feedMatches, judge, LIMIT, sameAs, type Close } from './rules.ts';
import { closesBefore, conditions, followed, log, mark, rebuild, saveCloses, saveQuotes, type Mark, type QuoteRow } from './store.ts';
import type { Instrument, Market, Session } from './types.ts';

export type Deps = {
  db: Db; fetch: typeof fetch; now: () => number; fredKey?: string;
  /** The clock is fixed for tests on this PC, so live prices would not match it. */
  frozen?: boolean;
};

export const YAHOO = 'Yahoo Finance';
const SILENT = `${YAHOO} sent no price`, RESTATED = 'Yahoo changed its last close', SPLITTING = 'A share split is being checked';

/** Full histories read per run when something looks wrong. More than this many at once is Yahoo's problem, not a split. */
const MOST_RELOADS = 5;
const AN_HOUR = 3600_000;

type Decision =
  | { show: Reading; state: 'ok' | 'late'; reason: string; history?: Close[] }
  | { keep: Pick<Mark, 'state' | 'reason' | 'held'> }
  | { leave: true };

/**
 * Reads every followed share and index of one market, checks each, and saves what passes.
 * With `closing`, prices that pass are also saved as the close of `session`. `only` limits it to one share.
 */
export async function readMarket(d: Deps, m: Market, session: Session, closing: boolean, only?: string): Promise<void> {
  const { db, now } = d, readAt = now(), zone = zoneOf(m), job = only ? `one:${only}` : `${closing ? 'close' : 'live'}:${m}`;
  const list = (await followed(db, m)).filter(i => !only || i.symbol === only), symbols = list.map(i => i.symbol);
  if (!list.length) return;
  const shares = list.filter(i => i.kind === 'share').map(i => i.symbol), indexes = list.filter(i => i.kind === 'index').map(i => i.symbol);

  const down = new Map<string, string>(); // symbol to what the failed request said
  const orDown = <T>(asked: string[], p: Promise<T>) => p.catch((e: unknown) => {
    if (!(e instanceof FeedDown)) throw e;
    for (const s of asked) down.set(s, e.message);
    return null;
  });
  const [before, known, today, past, ...charts] = await Promise.all([
    closesBefore(db, symbols, session.date, 5),
    conditions(db, symbols),
    orDown(shares, fetchShares(shares, d.fetch, zone)),
    orDown([], fetchDaily(symbols, d.fetch, zone)), // only a check, so its absence stops nothing
    ...indexes.map(s => orDown([s], fetchChart(s, '1d', d.fetch))),
  ]);
  const readings = new Map<string, Reading>(today ?? []);
  indexes.forEach((s, n) => { if (charts[n]) readings.set(s, charts[n].reading); });

  let reloads = 0;
  /** For a price that jumped, or a last close that no longer matches: was it a split? */
  async function split(i: Instrument, price: number, saved: Close[]): Promise<'no' | 'unfinished' | Close[]> {
    const last = saved.at(-1);
    if (i.kind === 'index' || !last || reloads++ >= MOST_RELOADS) return 'no';
    const chart = await fetchChart(i.symbol, '1y', d.fetch).catch(() => null);
    if (!chart?.splits.some(s => s.date > last.date && s.date <= session.date)) return 'no';
    const history = cleanBars(chart.bars).filter(b => b.date < session.date), adjusted = history.at(-1);
    return adjusted && Math.abs(price / adjusted.close - 1) * 100 <= LIMIT[m] ? history : 'unfinished';
  }

  async function decide(i: Instrument): Promise<Decision> {
    const r = readings.get(i.symbol), was = known.get(i.symbol), saved = before.get(i.symbol)!, held = was?.held ?? null;
    if (!r) return down.has(i.symbol) ? { leave: true } : { keep: { state: 'late', reason: SILENT, held } };
    const ask = (closes: Close[], date: string) => judge(r, {
      symbol: i.symbol, currency: i.currency, market: m, session: date, kind: i.kind, previous: closes.at(-1)?.close ?? null, held, readAt,
    });
    const hold = (reason: string): Decision =>
      ({ keep: { state: 'checking', reason, held: held && sameAs(r.price, held.price) ? held : { price: r.price, at: readAt } } });

    const verdict = ask(saved, session.date);
    if (verdict.state === 'wrong') return { keep: { ...verdict, held: null } };
    if (verdict.state === 'late') {
      if (held) return { leave: true }; // still the price we did not believe
      // A session we have not shown yet. It must pass the same checks, against the close before it.
      if (r.date < session.date && r.date >= (was?.session ?? '') && ask(saved.filter(c => c.date < r.date), r.date).state === 'ok')
        return { show: r, ...verdict, state: 'late' };
      return { keep: { ...verdict, held: null } };
    }

    const feed: RawBar[] = past?.get(i.symbol) ?? [], restated = feedMatches(feed, saved, session.date) === 'differs';
    if (verdict.state === 'ok' && !verdict.reason && !restated) return { show: r, state: 'ok', reason: '' };

    const found = await split(i, r.price, saved);
    if (found === 'unfinished') return hold(SPLITTING);
    if (found !== 'no') return { show: r, state: 'ok', reason: '', history: found };
    if (!restated) return verdict.state === 'ok' ? { show: r, state: 'ok', reason: verdict.reason } : hold(verdict.reason);

    // Yahoo corrects some closes a day later. Believe it only if it still says so at the second run after the close.
    if (!(closing && was?.reason === RESTATED && held && readAt - held.at >= AN_HOUR)) return hold(RESTATED);
    const right = feed.filter(b => b.date < session.date && b.close !== null).at(-1)!;
    const corrected = { date: right.date, close: right.close!, volume: null };
    const again = ask([...saved.filter(c => c.date < right.date), corrected], session.date);
    return again.state === 'ok' ? { show: r, state: 'ok', reason: again.reason, history: [corrected] } : hold(again.reason);
  }

  const closes: (Close & { symbol: string; source: string })[] = [], rows: QuoteRow[] = [], marks: Mark[] = [], notes = new Set(down.values());
  let read = 0;
  for (const i of list) {
    const x = await decide(i);
    if ('leave' in x) continue;
    if ('keep' in x) {
      const last = before.get(i.symbol)!.at(-1);
      marks.push({ symbol: i.symbol, ...x.keep, at: readAt, last: last ? { date: last.date, close: last.close, at: sessionOn(m, last.date)?.close ?? 0 } : null });
      if (x.keep.state !== 'late' || x.keep.reason === SILENT) notes.add(`${i.symbol}: ${x.keep.reason}`);
      else read++;
      continue;
    }
    const r = x.show;
    read++;
    rows.push({
      symbol: i.symbol, session: r.date, price: r.price, first: r.first, high: r.high, low: r.low, volume: r.volume, points: r.points,
      asOf: r.asOf, fetchedAt: readAt, state: x.state, reason: x.reason, held: null,
    });
    for (const c of x.history ?? []) closes.push({ ...c, symbol: i.symbol, source: YAHOO });
    if (closing && x.state === 'ok') closes.push({ symbol: i.symbol, date: session.date, close: r.price, volume: r.volume, source: YAHOO });
  }
  await saveCloses(db, closes);
  await saveQuotes(db, rows);
  await mark(db, marks);
  if (closes.length) await rebuild(db, m);
  const all = !read && down.size === list.length;
  await log(db, job, YAHOO, !notes.size, all ? [...notes].join('. ') : [`${read} of ${list.length} prices read`, ...notes].join('. '), readAt);
}
