// Turns the two API answers into the shape the approved screens were drawn from (the mockup's window.D),
// with each price's condition, the day its change counts from and when it was read.
import type { Base, Live, LiveQuote } from '../src/api.ts';
import type { Area, Bed, Dubai } from '../src/property/dubai.ts';
import type { AbuDhabi, City } from '../src/property/manual.ts';
import type { State } from '../src/rules.ts';
import type { SourceRow } from '../src/sources.ts';
import type { Instrument, Market } from '../src/types.ts';

export const DOHA = 3 * 3600_000;
export const dohaDate = (ms: number) => new Date(ms + DOHA).toISOString().slice(0, 10);
export const midnight = (date: string) => Date.parse(date + 'T00:00:00Z') - DOHA;
/** Hours since midnight in Doha on `date`, to the nearest 3.6 seconds. */
export const hoursOn = (date: string, ms: number) => Math.round((ms - midnight(date)) / 3600) / 1000;

export type Day = { t: number[]; v: number[]; o: number | null; h: number | null; l: number | null };
type Price = {
  id: string; m: Market;
  /** Price, previous close and our own change in %. */
  p: number; v: number | null; d: number | null;
  /** The day the change counts from, when it is not the day before. */
  since: string | null;
  session: string; asOf: number | null; state: State; reason: string;
  /** Today's line, in Doha hours of the session's own day. */
  day: Day;
};
/** An index before its first price: launch day, or a Gulf index Yahoo has no closes for yet. */
type NoPrice = Omit<Price, 'p' | 'session'> & { p: null; session: null };
export type IndexView = (Price | NoPrice) & { k: string; n: string; h: { d: string[]; v: number[] } | null };
export type ShareView = Price & { s: string; n: string; f: string; c: string; q: number | null; a: number | null; h: (number | null)[] };
export type View = {
  /** The moment, and the same moment in hours since midnight in Doha. */
  at: number; now: number; today: string;
  idx: IndexView[]; cal: Partial<Record<Market, string[]>>; shares: ShareView[];
  dubai: Area[]; city: Dubai['city']; beds: Bed[]; india: City[];
  homes: { dubai: Pick<Dubai, 'through' | 'yearChange' | 'average12' | 'sales'> | null; india: string | null; abuDhabi: AbuDhabi | null };
  /** Riyals for one unit. */
  fx: { AED: { r: number }; INR: { r: number | null }; USD: { r: number } }; ratesDate: string | null;
  stars: string[]; sources: SourceRow[];
  /** Followed, but with no price of any kind yet. */
  missing: string[];
};

const EMPTY: Day = { t: [], v: [], o: null, h: null, l: null };

function price(i: Instrument, q: LiveQuote | undefined, closes: [string, number][]): Price | null {
  if (q) {
    return {
      id: i.symbol, m: i.market, p: q.price, v: q.last?.close ?? null, d: q.pct, since: q.since, session: q.session, asOf: q.asOf,
      state: q.state, reason: q.reason,
      day: { t: q.points.map(p => hoursOn(q.session, p[0])), v: q.points.map(p => p[1]), o: q.first, h: q.high, l: q.low },
    };
  }
  const [last, before] = [closes.at(-1), closes.at(-2)];
  if (!last) return null;
  return {
    id: i.symbol, m: i.market, p: last[1], v: before?.[1] ?? null, d: before ? (last[1] / before[1] - 1) * 100 : null, since: null,
    session: last[0], asOf: null, state: 'late', reason: 'No new price yet', day: EMPTY,
  };
}

export function toView(b: Base, l: Live): View {
  const today = dohaDate(l.now), missing: string[] = [];
  const closes = (s: string) => b.history[s] ?? [];
  // A share with no price is left out. An index stays, with none, because every screen names its market's index.
  const priced = b.shares.map(i => ({ i, x: price(i, l.quotes[i.symbol], closes(i.symbol)) }))
    .filter(({ i, x }) => x || (missing.push(i.symbol), i.kind === 'index'));

  // Each market's trading days are the days any of its shares has a close, plus the day of its newest price.
  const cal: Partial<Record<Market, string[]>> = {};
  for (const { i, x } of priced) {
    if (i.kind !== 'share') continue;
    const days = new Set(cal[i.market]);
    for (const [d] of closes(i.symbol)) days.add(d);
    days.add(x!.session);
    cal[i.market] = [...days];
  }
  for (const m in cal) cal[m as Market]!.sort();

  const idx: IndexView[] = [], shares: ShareView[] = [];
  for (const { i, x } of priced) {
    const own = new Map(closes(i.symbol));
    if (x && x.asOf !== null) own.set(x.session, x.p);
    if (i.kind === 'index') {
      const days = [...own.keys()].sort(), none: NoPrice = {
        id: i.symbol, m: i.market, p: null, v: null, d: null, since: null, session: null, asOf: null, state: 'late', reason: 'No price yet', day: EMPTY,
      };
      idx.push({ ...(x ?? none), k: i.code, n: i.name, h: closes(i.symbol).length > 5 ? { d: days, v: days.map(d => own.get(d)!) } : null });
    } else {
      shares.push({
        ...x!, s: i.code, n: i.name, f: i.fullName, c: i.currency, q: l.quotes[i.symbol]?.volume ?? null, a: b.usual[i.symbol] ?? null,
        h: cal[i.market]!.map(d => own.get(d) ?? null),
      });
    }
  }

  const dubai = b.property.dubai as Dubai | null, india = b.property.india as { through: string; cities: City[] } | null;
  return {
    at: l.now, now: hoursOn(today, l.now), today, idx, cal, shares,
    dubai: dubai?.areas ?? [], city: dubai?.city ?? [], beds: dubai?.beds ?? [], india: india?.cities ?? [],
    homes: {
      dubai: dubai && { through: dubai.through, yearChange: dubai.yearChange, average12: dubai.average12, sales: dubai.sales },
      india: india?.through ?? null, abuDhabi: b.property.abuDhabi as AbuDhabi | null,
    },
    fx: { AED: { r: b.rates.AED }, INR: { r: b.rates.INR }, USD: { r: b.rates.USD } }, ratesDate: b.rates.date,
    stars: l.stars, sources: l.sources, missing,
  };
}
