import { HOLIDAYS } from './holidays.ts';
import type { Market, Session } from './types.ts';

const DAY = 86_400_000;

/** Normal hours in the exchange's own local time, and the weekdays it rests on (0 is Sunday). */
const RULES: Record<Market, { zone: string; hours: [string, string]; rest: number[] }> = {
  Qatar: { zone: 'Asia/Qatar', hours: ['09:30', '13:15'], rest: [5, 6] },
  Dubai: { zone: 'Asia/Dubai', hours: ['10:00', '15:00'], rest: [6, 0] },
  'Abu Dhabi': { zone: 'Asia/Dubai', hours: ['10:00', '15:00'], rest: [6, 0] },
  India: { zone: 'Asia/Kolkata', hours: ['09:15', '15:30'], rest: [6, 0] },
  USA: { zone: 'America/New_York', hours: ['09:30', '16:00'], rest: [6, 0] },
};
export const zoneOf = (m: Market) => RULES[m].zone;

// Asking for the time in another zone is slow, and Cloudflare allows 10 ms a visit.
// So the clocks are made when the app starts, and each zone's distance from UTC is remembered by the hour.
const clocks = new Map([...Object.values(RULES).map(r => r.zone), 'Europe/London'].map(zone => [zone, new Intl.DateTimeFormat('en-GB', {
  timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
})]));
const offsets = new Map<string, number>();
const HOUR = 3600_000;

/** How far `zone` is ahead of UTC at that moment. Clocks only ever change on the hour. */
function ahead(zone: string, at: number): number {
  const hour = Math.floor(at / HOUR) * HOUR, key = zone + hour;
  let ms = offsets.get(key);
  if (ms === undefined) {
    const p = Object.fromEntries(clocks.get(zone)!.formatToParts(hour).map(x => [x.type, x.value]));
    ms = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}Z`) - hour;
    if (offsets.size > 5000) offsets.clear();
    offsets.set(key, ms);
  }
  return ms;
}
for (const zone of clocks.keys()) ahead(zone, 0);

export const dateIn = (zone: string, at: number) => new Date(at + ahead(zone, at)).toISOString().slice(0, 10);
export const localDate = (m: Market, at: number) => dateIn(RULES[m].zone, at);

function at(zone: string, date: string, time: string): number {
  const want = Date.parse(`${date}T${time}Z`);
  return want - ahead(zone, want - ahead(zone, want)); // asking twice settles the days a clock changes
}

const weekday = (date: string) => new Date(`${date}T00:00Z`).getUTCDay();
const shift = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

export function sessionOn(m: Market, date: string): Session | null {
  const { zone, hours, rest } = RULES[m], h = HOLIDAYS[m];
  if (rest.includes(weekday(date)) || h.closed[date]) return null;
  const [open, close] = h.hours[date] ?? hours;
  return { date, open: at(zone, date, open), close: at(zone, date, close) };
}

/** The last session before `date`, not counting `date` itself. */
export function previousSession(m: Market, date: string): Session {
  for (let d = shift(date, -1); ; d = shift(d, -1)) {
    const s = sessionOn(m, d);
    if (s) return s;
  }
}

/** The session whose prices we should have by now: today's once it has opened, otherwise the one before. */
export function lastSession(m: Market, now: number): Session {
  const today = localDate(m, now), s = sessionOn(m, today);
  return s && now >= s.open ? s : previousSession(m, today);
}

export type Phase = 'before' | 'open' | 'after' | 'holiday' | 'weekend';
export function phase(m: Market, now: number): Phase {
  const date = localDate(m, now), s = sessionOn(m, date);
  if (!s) return RULES[m].rest.includes(weekday(date)) ? 'weekend' : 'holiday';
  return now < s.open ? 'before' : now < s.close ? 'open' : 'after';
}

export type Change = { kind: 'opens' | 'closes'; at: number; unless: string | null };
export function nextChange(m: Market, now: number): Change {
  for (let d = localDate(m, now); ; d = shift(d, 1)) {
    const s = sessionOn(m, d);
    if (!s || now >= s.close) continue;
    return now < s.open ? { kind: 'opens', at: s.open, unless: HOLIDAYS[m].unsure[d] ?? null } : { kind: 'closes', at: s.close, unless: null };
  }
}
