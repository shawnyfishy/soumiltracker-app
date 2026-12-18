// What every screen reads: the latest prices, worked out the way the approved mockup worked them out,
// the clock, and what Soumil has chosen. `put` replaces all of it when new prices arrive.
import type { Base, Live } from '../src/api.ts';
import { localDate, nextChange, phase, sessionOn } from '../src/calendar.ts';
import { INDEXES } from '../src/list.ts';
import type { Market } from '../src/types.ts';
import { $$, RATE, day, pct } from './lib/format.ts';
import { sentence } from './sentence.ts';
import { dohaDate, hoursOn, toView, type View } from './view.ts';

export const ORDER: Market[] = ['Qatar', 'Dubai', 'Abu Dhabi', 'India', 'USA'], LANES: Market[] = ['India', 'Dubai', 'Abu Dhabi', 'Qatar', 'USA'];
export const CITY: Record<Market, [string, number]> = { Qatar: ['Doha', 0], Dubai: ['Dubai', 1], 'Abu Dhabi': ['Abu Dhabi', 1], India: ['Mumbai', 2.5], USA: ['New York', -8] };
export const WEEK: Partial<Record<Market, string>> = { Qatar: 'Sunday to Thursday' };
export const key = (m: string) => m.split(' ')[0];

export let V: View, LIVE: Live, TODAY: string, SAY: { head: string; sub: string };
export let IX: any[] = [], MAIN: Record<string, any> = {}, SH: any[] = [], DXB: any[] = [], IND: any[] = [];
export let C0: [string, number, number, number, number] | undefined, C12 = NaN, CITYY = NaN;

/* ---------- the clock: the server's moment, moving on with the page ---------- */
let at0 = 0, t0 = 0;
export const nowMs = () => at0 + (performance.now() - t0);
/** Hours since midnight in Doha today. */
export const now = () => hoursOn(TODAY, nowMs());
/** Hours since midnight in Doha on the day of a moment. */
export const hh = (ms: number) => hoursOn(dohaDate(ms), ms);
export const shift = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * 864e5).toISOString().slice(0, 10);

/** The market is trading and the price on screen is from this session. */
/** The exchange is trading now, whether or not today's first price has come in. */
export const trading = (m: Market) => phase(m, nowMs()) === 'open';
export const open = (m: Market) => phase(m, nowMs()) === 'open' && MAIN[m]?.session === localDate(m, nowMs());
export const live = (m: Market, session: string) => phase(m, nowMs()) === 'open' && session === localDate(m, nowMs());
/** The next opening or closing: [kind, moment, the holiday that may cancel it]. */
export const when = (m: Market): ['opens' | 'closes', number, string | null] => {
  const c = nextChange(m, nowMs());
  return [c.kind, c.at, c.unless];
};
/** Opening and closing time of one session, in hours since midnight in Doha on that day. */
export const hoursOf = (m: Market, date: string): [number, number] | null => {
  const s = sessionOn(m, date);
  return s ? [hoursOn(date, s.open), hoursOn(date, s.close)] : null;
};
/** The hours of the session that is open now, or of the next one. */
export const hoursNext = (m: Market): [number, number] => {
  const [kind, at] = when(m), s = sessionOn(m, localDate(m, kind === 'opens' ? at : nowMs()))!, d = dohaDate(s.open);
  return [hoursOn(d, s.open), hoursOn(d, s.close)];
};
/** "today", "tonight" (for midnight at the end of today), "tomorrow" or the weekday, in Doha. */
export const dayname = (at: number) => {
  const d = Math.round((Date.parse(dohaDate(at)) - Date.parse(dohaDate(nowMs()))) / 864e5);
  return d === 1 && hh(at) === 0 ? 'tonight' : d < 1 ? 'today' : d === 1 ? 'tomorrow' : day(at, { weekday: 'long', timeZone: 'Asia/Qatar' });
};

/* ---------- periods of the home figures ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ym = (s: string) => [+s.slice(0, 4), +s.slice(5, 7)];
/** "November 2026" */
export const monthYear = (s: string) => { const [y, m] = ym(s); return `${MONTHS[m - 1]} ${y}`; };
/** "July to September 2026", for a quarter's last day. */
export const quarter = (s: string) => { const [y, m] = ym(s); return `${MONTHS[m - 3]} to ${MONTHS[m - 1]} ${y}`; };
/** "January to June 2026", for a half year's last day. */
export const half = (s: string) => { const [y, m] = ym(s); return m === 6 ? `January to June ${y}` : `July to December ${y}`; };
export const nextHalf = (s: string) => { const [y, m] = ym(s); return m === 6 ? `July to December ${y}` : `January to June ${y + 1}`; };

/* ---------- months back, and the first price in the period ---------- */
export const back = (n: number) => { const d = new Date(TODAY + 'T12:00'); d.setMonth(d.getMonth() - n); return d.toISOString().slice(0, 10); };
export const since = (ds: string[], v: (number | null)[], n: number) => { const a = back(n); let k = Math.max(0, ds.findLastIndex(d => d <= a)); while (v[k] == null && k < v.length - 1) k++; return k; };
export const share = (id: string) => SH.find(s => s.id === id), home = (id: string) => DXB.concat(IND).find(a => a.id === id);

/* ---------- remembered choices ---------- */
export const load = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem('soumil.' + k)!) ?? d; } catch { return d; } };
export const save = (k: string, v: any) => { try { localStorage.setItem('soumil.' + k, JSON.stringify(v)); } catch { /* private mode */ } };
/** Starred shares are kept on the server, so the phone and the laptop agree. The compare list stays on this device. */
export const stars = new Set<string>();
export const CMP = ['#2a62d6', '#e4571b', '#b22a6b', '#1a9f6e'];
export const cmp: [string, number][] = load('cmp', [['QNBK.QA', 0], ['EMAAR.AE', 1], ['RELIANCE.NS', 2]]);
/** Set by main.ts: what to redraw after a change. */
export const hooks = {
  starred: () => {}, compared: (_full: boolean) => {}, due: () => {},
  /** Fetch the list and prices again, and redraw. */
  refresh: async () => {},
  /** A share stopped being followed: close anything showing it. */
  left: (_id: string) => {},
};
let saving = 0;

export async function toggleStar(id: string) {
  stars.has(id) ? stars.delete(id) : stars.add(id);
  $$('[data-star]').forEach(b => b.setAttribute('aria-pressed', stars.has(b.dataset.star)));
  hooks.starred();
  saving++;
  try {
    await fetch('/api/stars', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify([...stars]) });
  } catch { /* the next refresh shows what the server kept */ } finally { saving--; }
}
/** Why the server said no, in its own words, or null when it worked. */
async function ask(url: string, init: RequestInit): Promise<string | null> {
  try {
    const r = await fetch(url, init);
    if (r.ok) return null;
    return (await r.json().catch(() => null))?.error ?? 'That did not work. Try again in a minute.';
  } catch {
    return 'You are offline. Try again when you are back online.';
  }
}
export async function followShare(symbol: string): Promise<string | null> {
  const why = await ask('/api/shares', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ symbol }) });
  if (!why) await hooks.refresh();
  return why;
}
export async function unfollowShare(id: string): Promise<string | null> {
  const why = await ask('/api/shares/' + encodeURIComponent(id), { method: 'DELETE' });
  if (why) return why;
  hooks.left(id);
  stars.delete(id);
  const i = cmp.findIndex(c => c[0] === id);
  if (i >= 0) { cmp.splice(i, 1); save('cmp', cmp); }
  await hooks.refresh();
  return null;
}
export function toggleCmp(id: string) {
  const i = cmp.findIndex(c => c[0] === id);
  if (i >= 0) cmp.splice(i, 1);
  else if (cmp.length < 4) cmp.push([id, [0, 1, 2, 3].find(k => !cmp.some(c => c[1] === k))!]);
  else return hooks.compared(true);
  save('cmp', cmp);
  $$('.add[data-cmp]').forEach(b => b.setAttribute('aria-pressed', cmp.some(c => c[0] === b.dataset.cmp)));
  hooks.compared(false);
}

/* ---------- new prices ---------- */
const mean = (L: any[]) => L.reduce((a, r) => a + r[1], 0) / L.length;
const order = (symbol: string) => INDEXES.findIndex(i => i.symbol === symbol);

export function put(b: Base, l: Live) {
  V = toView(b, l); LIVE = l; TODAY = V.today; SAY = sentence(l);
  at0 = l.now; t0 = performance.now();
  Object.assign(RATE, { AED: V.fx.AED.r, INR: V.fx.INR.r ?? NaN, USD: V.fx.USD.r });
  IX = [...V.idx].sort((a, b) => order(a.id) - order(b.id));
  MAIN = Object.fromEntries(ORDER.map(m => [m, IX.find(i => i.m === m)]));
  SH = V.shares.map(s => {
    const c = V.cal[s.m]!, v = s.h.filter(x => x != null) as number[], mv = (n: number) => pct(s.p, s.h[since(c, s.h, n)]);
    return { ...s, m1: mv(1), m3: mv(3), y1: mv(12), lo: Math.min(...v), hi: Math.max(...v), q$: s.p * RATE[s.c] };
  });
  DXB = V.dubai.map(a => ({ ...a, id: 'Dubai:' + a.n, m: 'Dubai', c: 'AED' }));
  IND = V.india.map(a => ({ ...a, id: 'India:' + a.n, m: 'India', c: 'INR' }));
  // One month against the same month last year misleads: late sales are still being registered. Compare two full 12-month windows.
  C0 = V.city.at(-1); C12 = mean(V.city.slice(-12)); CITYY = pct(C12, mean(V.city.slice(-24, -12)));
  if (!saving) { stars.clear(); for (const s of V.stars) if (share(s)) stars.add(s); }
  for (let i = cmp.length - 1; i >= 0; i--) if (!share(cmp[i][0])) cmp.splice(i, 1);
}
