// The one place that words a price's condition: why it is old, held or missing, and what its change counts over.
// Every screen takes its words from here, so the same price never reads two ways.
import { dohaDate, type ShareView } from './view.ts';

type Priced = Pick<ShareView, 'state' | 'reason' | 'session' | 'asOf' | 'since'>;

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const noon = (date: string) => new Date(date + 'T12:00:00Z');
const daysBefore = (date: string, today: string) => Math.round((noon(today).getTime() - noon(date).getTime()) / 864e5);
const clock = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().slice(11, 16);
/** "Thursday 17 December". */
const long = (date: string) => { const d = noon(date); return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`; };
/** "Thursday" within the last week, otherwise "9 December". */
const dayWord = (date: string, today: string) => {
  const n = daysBefore(date, today), d = noon(date);
  return n >= 1 && n <= 6 ? WEEKDAY[d.getUTCDay()] : `${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`;
};
/** When a price was read, in Doha time: the minute alone if it was today. */
const from = (q: Priced, today: string) => {
  if (q.asOf == null) return long(q.session);
  const date = dohaDate(q.asOf);
  return date === today ? clock(q.asOf) : `${long(date)}, ${clock(q.asOf)}`;
};
const bare = (s: string) => s.replace(/\.$/, '');

/** A sentence for the detail panel, or null when the price is simply today's. */
export function note(q: Priced, today: string): string | null {
  if (q.state === 'ok') return q.reason || null;
  if (q.state === 'checking') return `${bare(q.reason)}. This is the last confirmed price.`;
  if (q.state === 'wrong') return `The newest price failed our checks. This one is from ${from(q, today)}.`;
  if (q.reason === 'No new price yet') return `No new price yet. This is the close of ${long(q.session)}.`;
  if (q.reason === 'Yahoo Finance is not responding') return `Yahoo Finance is not responding. This price is from ${from(q, today)}.`;
  if (q.reason === 'Yahoo Finance sent no price') return `Yahoo Finance sent no new price. This one is from ${from(q, today)}.`;
  if (q.reason === 'It has not traded yet in this session') return `No trades yet today. This price is from ${from(q, today)}.`;
  if (q.reason.startsWith('The newest price is from')) return `No newer price yet. This one is from ${from(q, today)}.`;
  return `${bare(q.reason)}. This price is from ${from(q, today)}.`;
}

/** Two or three words for a crowded row, or null. */
export function tag(q: Priced, today: string): string | null {
  if (q.state === 'ok') return q.reason ? 'unusual move' : null;
  if (q.state === 'checking') return q.reason === 'Two sources disagree' ? 'sources disagree' : 'checking';
  const date = q.asOf == null ? q.session : dohaDate(q.asOf);
  return date === today && q.asOf != null ? `from ${clock(q.asOf)}` : `from ${dayWord(date, today)}`;
}

/** What a change counts over: "today", "on Thursday", or "since Thursday" when a session is missing in between. */
export function over(q: Priced, today: string): string {
  if (q.since) return `since ${dayWord(q.since, today)}`;
  return q.session === today ? 'today' : `on ${dayWord(q.session, today)}`;
}

/** The day a past move is measured against, for "closed 1.28% lower …": "than on Tuesday" across a missing close, "on Thursday" for an earlier day, "" for today. */
export function against(q: Priced, today: string): string {
  if (q.since) return `than on ${dayWord(q.since, today)}`;
  return q.session === today ? '' : `on ${dayWord(q.session, today)}`;
}

/** Shown while our own server cannot be reached. The page keeps what it last loaded. */
export function offline(checked: number, today: string): string {
  return `You are offline. Prices from ${dohaDate(checked) === today ? clock(checked) : `${long(dohaDate(checked))}, ${clock(checked)}`}.`;
}
