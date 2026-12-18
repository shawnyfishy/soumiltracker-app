// The sentence at the top of Today. Fixed rules, so it is never written by AI and is true at any hour.
import type { Live, LiveQuote } from '../src/api.ts';
import { localDate, phase, sessionOn } from '../src/calendar.ts';
import { INDEXES } from '../src/list.ts';
import type { Market } from '../src/types.ts';

const FLAT = 0.05, GULF_AND_INDIA = ['Qatar', 'Dubai', 'Abu Dhabi', 'India'] as const;
/** `since`: the change runs from that day's close, because a close in between is missing. */
type Move = { m: Market; pct: number; since?: string | null };

const headline = (m: Market) => INDEXES.find(i => i.market === m && i.position === 0)!.symbol;
const doha = (at: number) => new Date(at + 3 * 3600_000).toISOString().slice(11, 16);
const weekday = (date: string) => new Date(date + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
const join = (a: string[]) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
const word = (pct: number) => (Math.abs(pct) < FLAT ? 'flat' : pct > 0 ? 'up' : 'down');

/** Names that moved the same way, with Dubai and Abu Dhabi as "the UAE" when both are there. */
function groups(moves: Move[], key: (x: Move) => string): [Move, string[]][] {
  const by = new Map<string, Move[]>();
  for (const x of moves) by.set(key(x), [...(by.get(key(x)) ?? []), x]);
  return [...by.values()].map(g => {
    const uae = g.some(x => x.m === 'Dubai') && g.some(x => x.m === 'Abu Dhabi');
    return [g[0], g.filter(x => !(uae && x.m === 'Abu Dhabi')).map(x => (uae && x.m === 'Dubai' ? 'the UAE' : x.m))] as [Move, string[]];
  }).sort((a, b) => b[1].length - a[1].length);
}

/** "Qatar and the UAE closed lower, India was flat", then, apart, the changes measured from an earlier close. */
function clause(all: Move[], tense: 'past' | 'now'): [string, string] {
  const today = groups(all.filter(x => !x.since), x => word(x.pct)).map(([x, names]) => {
    const w = word(x.pct), many = names.length > 1;
    if (tense === 'now') return `${join(names)} ${many ? 'are' : 'is'} ${w}`;
    return `${join(names)} ${w === 'flat' ? (many ? 'were flat' : 'was flat') : w === 'up' ? 'closed higher' : 'closed lower'}`;
  }).join(', ');
  const earlier = groups(all.filter(x => x.since), x => word(x.pct) + x.since).map(([x, names]) => {
    const w = word(x.pct), many = names.length > 1, day = weekday(x.since!);
    if (tense === 'now') return `${join(names)} ${many ? 'are' : 'is'} ${w} since ${day}’s close`;
    return `${join(names)} ${w === 'flat' ? `${many ? 'were' : 'was'} level with ${day}` : `closed ${w === 'up' ? 'higher' : 'lower'} than on ${day}`}`;
  }).join(', ');
  return [today, earlier];
}
const past = (all: Move[]) => clause(all, 'past').filter(Boolean).join(', ');
const now = (all: Move[]) => { const [a, b] = clause(all, 'now'); return [a && upper(a) + ' so far.', b && upper(b) + '.'].filter(Boolean).join(' '); };

export function sentence(l: Live): { head: string; sub: string } {
  const at = l.now, fresh = (m: Market): LiveQuote | null => {
    const q = l.quotes[headline(m)];
    return q && q.state === 'ok' && q.pct !== null ? q : null;
  };
  const done: Move[] = [], trading: Move[] = [], opening: [Market, number][] = [], shut: Market[] = [], last = new Map<string, Move[]>();
  for (const m of GULF_AND_INDIA) {
    const today = sessionOn(m, localDate(m, at)), p = phase(m, at), q = fresh(m);
    if (p === 'open' || p === 'after') {
      if (q && q.session === today!.date) (p === 'open' ? trading : done).push({ m, pct: q.pct!, since: q.since });
      continue;
    }
    if (p === 'before') opening.push([m, today!.open]); else shut.push(m);
    if (q) last.set(q.session, [...(last.get(q.session) ?? []), { m, pct: q.pct!, since: q.since }]);
  }

  let head: string;
  if (done.length || trading.length) {
    const parts = [];
    if (done.length) parts.push(upper(past(done)) + '.');
    if (trading.length) parts.push(now(trading));
    for (const [m, at] of opening) parts.push(`${m} opens at ${doha(at)}.`);
    if (shut.length) parts.push(`${join(shut)} ${shut.length > 1 ? 'are' : 'is'} closed today.`);
    head = parts.join(' ');
  } else if (last.size) {
    head = [...last].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, moves]) => `On ${weekday(date)}, ${past(moves)}.`).join(' ');
  } else head = 'No new prices yet. These are the last closes.';

  const us = fresh('USA'), size = (pct: number) => Math.abs(pct).toFixed(2) + '%';
  let sub = '';
  if (us) {
    const live = phase('USA', at) === 'open' && us.session === localDate('USA', at), w = word(us.pct!), day = us.since ? weekday(us.since) : '';
    sub = live ? `Wall Street is still trading, ${w === 'flat' ? 'flat' : `${w} ${size(us.pct!)}`}${day ? ` since ${day}’s close` : ' so far'}.`
      : day ? `Wall Street ${w === 'flat' ? `was level with ${day}` : `closed ${size(us.pct!)} ${w === 'up' ? 'higher' : 'lower'} than on ${day}`}.`
      : `Wall Street closed ${w === 'flat' ? 'flat' : `${size(us.pct!)} ${w === 'up' ? 'higher' : 'lower'}`}.`;
  }
  return { head, sub };
}
