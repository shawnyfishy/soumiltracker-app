import { previousSession } from './calendar.ts';
import type { RawBar, Reading } from './feeds/yahoo.ts';
import type { Market } from './types.ts';

/** One past day we trust. */
export type Close = { date: string; close: number; volume: number | null };

/**
 * ok:       show it.
 * checking: too far from the last close to believe at once. Hold it until a second reading agrees.
 * late:     real, but from before this session. Show it with its date.
 * wrong:    not the thing we asked for. Never show it.
 */
export type State = 'ok' | 'checking' | 'late' | 'wrong';

/** The furthest one day can move a share before we ask for a second reading, in percent. */
export const LIMIT: Record<Market, number> = { Qatar: 16, Dubai: 16, 'Abu Dhabi': 16, India: 21, USA: 30 };

const SECOND_READING_AFTER = 5 * 60_000;
const percent = (now: number, before: number) => (now / before - 1) * 100;

/** Yahoo fills some days by repeating the day before with no volume. Those are not prices, so they go. */
export function cleanBars(bars: RawBar[]): Close[] {
  const out: Close[] = [];
  let last: number | null = null;
  for (const b of bars) {
    if (b.close === null || !(b.close > 0)) continue;
    if (!(b.volume === 0 && b.close === last)) out.push({ date: b.date, close: b.close, volume: b.volume });
    last = b.close;
  }
  return out;
}

/** The change since the newest saved close before `session`. `since` is set when that is not the session just before. */
export function change(price: number, saved: Close[], m: Market, session: string): { pct: number | null; since: string | null } {
  let last: Close | null = null;
  for (const c of saved) if (c.date < session && (!last || c.date > last.date)) last = c;
  if (!last) return { pct: null, since: null };
  return { pct: percent(price, last.close), since: last.date === previousSession(m, session).date ? null : last.date };
}

/** Two readings a few minutes apart count as the same price when they are within 2%. */
export const sameAs = (a: number, b: number) => Math.abs(percent(a, b)) <= 2;

export type Expected = {
  symbol: string; currency: string; market: Market; session: string; kind: 'share' | 'index';
  previous: number | null;
  /** A price we did not believe, and when we first read it. */
  held: { price: number; at: number } | null;
  /** When this reading was made. After the close the price keeps its own time, so that cannot be used. */
  readAt: number;
};

/** Every reading passes through here before it can reach the screen. */
export function judge(r: Reading, x: Expected): { state: State; reason: string } {
  if (r.symbol !== x.symbol) return { state: 'wrong', reason: `Asked for ${x.symbol} and got ${r.symbol}` };
  if (r.currency !== x.currency) return { state: 'wrong', reason: `Expected a price in ${x.currency} and got ${r.currency}` };
  if (!Number.isFinite(r.price) || r.price <= 0) return { state: 'wrong', reason: 'The price was not a number above zero' };
  if (r.date > x.session) return { state: 'wrong', reason: `The price is dated ${r.date}, after the last session` };
  if (r.date < x.session) return { state: 'late', reason: `The newest price is from ${r.date}` };
  if (x.kind === 'share' && r.volume === 0) return { state: 'late', reason: 'It has not traded yet in this session' };
  if (x.previous !== null) {
    const move = Math.abs(percent(r.price, x.previous));
    if (move > LIMIT[x.market]) {
      if (x.held && sameAs(r.price, x.held.price) && x.readAt - x.held.at >= SECOND_READING_AFTER)
        return { state: 'ok', reason: 'An unusually large move. The company may have split its shares or issued bonus shares.' };
      return { state: 'checking', reason: `The new price is ${move.toFixed(1)}% away from the last close, so it is being checked` };
    }
  }
  return { state: 'ok', reason: '' };
}

/** Two sources agree when they are within 0.1% of each other. */
export const agrees = (a: number, b: number) => Math.abs(percent(a, b)) <= 0.1;

/** Compares Yahoo's last close before `session` with ours. A copied day, or one we never saved, proves nothing. */
export function feedMatches(feed: RawBar[], saved: Close[], session: string): 'match' | 'differs' | 'no evidence' {
  const past = feed.filter(b => b.date < session && b.close !== null);
  const last = past.at(-1), before = past.at(-2);
  if (!last || !before || last.close === before.close) return 'no evidence';
  const ours = saved.find(c => c.date === last.date);
  if (!ours) return 'no evidence';
  return agrees(last.close!, ours.close) ? 'match' : 'differs';
}
