import { describe, expect, test } from 'vitest';
import { lastSession, localDate, nextChange, phase, previousSession, sessionOn } from '../src/calendar.ts';
import { HOLIDAYS } from '../src/holidays.ts';
import { MARKETS } from '../src/types.ts';

const z = (s: string) => Date.parse(s);

describe('sessionOn', () => {
  test('Qatar trades 09:30 to 13:15 Doha time', () => {
    expect(sessionOn('Qatar', '2026-12-17')).toEqual({ date: '2026-12-17', open: z('2026-12-17T06:30Z'), close: z('2026-12-17T10:15Z') });
  });
  test('India trades 09:15 to 15:30 Mumbai time', () => {
    expect(sessionOn('India', '2026-12-17')).toMatchObject({ open: z('2026-12-17T03:45Z'), close: z('2026-12-17T10:00Z') });
  });
  test.each(['Dubai', 'Abu Dhabi'] as const)('%s trades on Fridays', m => {
    expect(sessionOn(m, '2026-12-18')).toMatchObject({ open: z('2026-12-18T06:00Z'), close: z('2026-12-18T11:00Z') });
  });
  test('Qatar rests on Friday and Saturday and trades on Sunday', () => {
    expect(['2027-01-08', '2027-01-09', '2027-01-10'].map(d => !!sessionOn('Qatar', d))).toEqual([false, false, true]);
  });
  test('the others rest on Saturday and Sunday', () => {
    for (const m of ['Dubai', 'Abu Dhabi', 'India', 'USA'] as const)
      expect(['2027-01-09', '2027-01-10', '2027-01-11'].map(d => !!sessionOn(m, d))).toEqual([false, false, true]);
  });
  test('Wall Street closes at midnight in Doha in winter and 23:00 in summer', () => {
    expect(sessionOn('USA', '2026-12-17')!.close).toBe(z('2026-12-17T21:00Z'));
    expect(sessionOn('USA', '2027-07-15')!.close).toBe(z('2027-07-15T20:00Z'));
  });
  test('the weeks when New York has changed its clocks are right', () => {
    expect(sessionOn('USA', '2027-03-12')!.open).toBe(z('2027-03-12T14:30Z'));
    expect(sessionOn('USA', '2027-03-15')!.open).toBe(z('2027-03-15T13:30Z'));
  });
  test('Wall Street closes three hours early on Christmas Eve and not at all on Christmas Day', () => {
    expect(sessionOn('USA', '2026-12-24')!.close).toBe(z('2026-12-24T18:00Z'));
    expect(sessionOn('USA', '2026-12-25')).toBeNull();
  });
});

describe('phase', () => {
  test.each([
    ['Qatar', '2026-12-17T06:29Z', 'before'], ['Qatar', '2026-12-17T06:30Z', 'open'], ['Qatar', '2026-12-17T10:15Z', 'after'],
    ['Qatar', '2026-12-18T08:00Z', 'weekend'], ['USA', '2026-12-25T16:00Z', 'holiday'],
    ['USA', '2026-12-18T03:00Z', 'after'], // 06:00 in Doha, still Thursday evening in New York
  ] as const)('%s at %s is %s', (m, at, want) => expect(phase(m, z(at))).toBe(want));
});

describe('previousSession and nextChange', () => {
  test('skips the weekend', () => {
    expect(previousSession('Qatar', '2026-12-20').date).toBe('2026-12-17');
    expect(previousSession('Dubai', '2026-12-21').date).toBe('2026-12-18');
  });
  test('skips a holiday', () => expect(previousSession('USA', '2026-12-28').date).toBe('2026-12-24'));
  test('names the next opening and what could move it', () => {
    // National Day fell on Friday 18 December 2026 and Thursday 17 traded, so Sunday 20 is an ordinary day.
    expect(nextChange('Qatar', z('2026-12-17T16:18Z'))).toEqual({ kind: 'opens', at: z('2026-12-20T06:30Z'), unless: null });
    expect(nextChange('Qatar', z('2027-02-08T16:00Z'))).toEqual({ kind: 'opens', at: z('2027-02-09T06:30Z'), unless: 'National Sport Day' });
  });
  test('an open market closes next', () => {
    expect(nextChange('USA', z('2026-12-17T16:18Z'))).toEqual({ kind: 'closes', at: z('2026-12-17T21:00Z'), unless: null });
  });
  test('before the opening, it opens today', () => {
    expect(nextChange('India', z('2026-12-17T03:00Z'))).toEqual({ kind: 'opens', at: z('2026-12-17T03:45Z'), unless: null });
  });
});

test('lastSession is today once it has opened, and the one before until then', () => {
  expect(lastSession('Qatar', z('2026-12-17T06:30Z')).date).toBe('2026-12-17');
  expect(lastSession('Qatar', z('2026-12-17T06:29Z')).date).toBe('2026-12-16');
  expect(lastSession('Qatar', z('2026-12-19T12:00Z')).date).toBe('2026-12-17');
  expect(lastSession('USA', z('2026-12-18T03:00Z')).date).toBe('2026-12-17'); // early Friday in Doha
});

test('localDate is the date at the exchange', () => {
  expect(localDate('USA', z('2026-12-18T03:00Z'))).toBe('2026-12-17');
  expect(localDate('India', z('2026-12-17T19:00Z'))).toBe('2026-12-18');
});

describe('the holiday list', () => {
  test.each(MARKETS)('%s says where its dates came from and when they were checked', m => {
    expect(HOLIDAYS[m].source).toMatch(/^https:\/\//);
    expect(HOLIDAYS[m].checked).toMatch(/^20\d\d-\d\d-\d\d$/);
  });
  test.each(MARKETS)('%s never lists one date as both certain and uncertain', m => {
    expect(Object.keys(HOLIDAYS[m].closed).filter(d => d in HOLIDAYS[m].unsure)).toEqual([]);
  });
  test.each(MARKETS)('%s has dates for next year once December starts', m => {
    const now = new Date(), year = now.getUTCFullYear() + (now.getUTCMonth() === 11 ? 1 : 0);
    const h = HOLIDAYS[m];
    expect(Object.keys({ ...h.closed, ...h.unsure, ...h.hours }).some(d => d.startsWith(String(year)))).toBe(true);
  });
});
