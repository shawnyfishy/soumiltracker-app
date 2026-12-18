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

/** "Qatar and the UAE closed lower, India was flat". Dubai and Abu Dhabi share a name only when they moved the same way. */
function clause(all: Move[], tense: 'past' | 'now'): string {
  const moves = all.filter(x => !x.since), gaps = all.filter(x => x.since);
  const groups = new Map<string, string[]>(), of = (m: Market) => moves.find(x => x.m === m);
  const dubai = of('Dubai'), abuDhabi = of('Abu Dhabi'), uae = dubai && abuDhabi && word(dubai.pct) === word(abuDhabi.pct);
  for (const x of moves) {
    if (uae && x.m === 'Abu Dhabi') continue;
    const name = uae && x.m === 'Dubai' ? 'the UAE' : x.m, w = word(x.pct);
    groups.set(w, [...(groups.get(w) ?? []), name]);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length).map(([w, names]) => {
    const many = names.length > 1;
    if (tense === 'now') return `${join(names)} ${many ? 'are' : 'is'} ${w}`;
    return `${join(names)} ${w === 'flat' ? (many ? 'were flat' : 'was flat') : w === 'up' ? 'closed higher' : 'closed lower'}`;
  }).concat(gaps.map(({ m, pct, since }) => {
    const w = word(pct), day = weekday(since!);
    if (tense === 'now') return `${m} is ${w} since ${day}`;
    return `${m} ${w === 'flat' ? `was level with ${day}` : `closed ${w === 'up' ? 'higher' : 'lower'} than on ${day}`}`;
  })).join(', ');
}

export function sentence(l: Live): { head: string; sub: string } {
  const now = l.now, fresh = (m: Market): LiveQuote | null => {
    const q = l.quotes[headline(m)];
    return q && q.state === 'ok' && q.pct !== null ? q : null;
  };
  const done: Move[] = [], trading: Move[] = [], opening: [Market, number][] = [], shut: Market[] = [], last = new Map<string, Move[]>();
  for (const m of GULF_AND_INDIA) {
    const today = sessionOn(m, localDate(m, now)), p = phase(m, now), q = fresh(m);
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
    if (done.length) parts.push(upper(clause(done, 'past')) + '.');
    if (trading.length) parts.push(upper(clause(trading, 'now')) + ' so far.');
    for (const [m, at] of opening) parts.push(`${m} opens at ${doha(at)}.`);
    if (shut.length) parts.push(`${join(shut)} ${shut.length > 1 ? 'are' : 'is'} closed today.`);
    head = parts.join(' ');
  } else if (last.size) {
    head = [...last].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, moves]) => `On ${weekday(date)}, ${clause(moves, 'past')}.`).join(' ');
  } else head = 'No new prices yet. These are the last closes.';

  const us = fresh('USA'), size = (pct: number) => Math.abs(pct).toFixed(2) + '%';
  let sub = '';
  if (us) {
    const live = phase('USA', now) === 'open' && us.session === localDate('USA', now), w = word(us.pct!);
    sub = live ? `Wall Street is still trading, ${w === 'flat' ? 'flat' : `${w} ${size(us.pct!)}`} so far.`
      : `Wall Street closed ${w === 'flat' ? 'flat' : `${size(us.pct!)} ${w === 'up' ? 'higher' : 'lower'}`}.`;
  }
  return { head, sub };
}
