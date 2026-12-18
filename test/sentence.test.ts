import { describe, expect, test } from 'vitest';
import type { Live, LiveQuote } from '../src/api.ts';
import { sentence } from '../web/sentence.ts';

const MAIN = { Qatar: '^GNRI.QA', Dubai: 'DFMGI.AE', 'Abu Dhabi': 'FADGI.FGI', India: '^NSEI', USA: '^GSPC' } as const;
type Name = keyof typeof MAIN;
const quote = (symbol: string, pct: number, session: string, state: LiveQuote['state'] = 'ok'): LiveQuote => ({
  symbol, session, price: 100, first: 100, high: 100, low: 100, volume: null, points: [], asOf: 0, fetchedAt: 0,
  state, reason: '', held: null, last: null, pct, since: null,
});
/** Wednesday's closes, then whatever the test sets for today. */
function at(doha: string, today: Partial<Record<Name, number | [number, string] | [number, string, LiveQuote['state']]>> = {}): Live {
  const quotes: Record<string, LiveQuote> = {};
  for (const m of Object.keys(MAIN) as Name[]) {
    const t = today[m], [pct, session, state] = t === undefined ? [{ Qatar: -0.12, Dubai: -0.31, 'Abu Dhabi': -0.61, India: -0.03, USA: 2.45 }[m], '2026-12-16'] : Array.isArray(t) ? t : [t, '2026-12-17'];
    quotes[MAIN[m]] = quote(MAIN[m], pct, session, state);
  }
  return { now: Date.parse(doha + '+03:00'), more: false, quotes, stars: [], sources: [] };
}
const EVENING = { Qatar: -0.12, Dubai: -0.31, 'Abu Dhabi': -0.61, India: -0.03, USA: 2.45 };

describe('the sentence at the top of Today', () => {
  test('in the evening, with Wall Street trading', () => {
    expect(sentence(at('2026-12-17T19:18', EVENING))).toEqual({
      head: 'Qatar and the UAE closed lower, India was flat.', sub: 'Wall Street is still trading, up 2.45% so far.',
    });
  });
  test('mid-morning, with everything trading', () => {
    expect(sentence(at('2026-12-17T10:30', { Qatar: -0.2, Dubai: -0.1, 'Abu Dhabi': -0.3, India: 0.01 }))).toEqual({
      head: 'Qatar and the UAE are down, India is flat so far.', sub: 'Wall Street closed 2.45% higher.',
    });
  });
  test('after India and Qatar have finished', () => {
    expect(sentence(at('2026-12-17T13:30', { Qatar: -0.2, Dubai: -0.1, 'Abu Dhabi': -0.3, India: 0.01 })).head)
      .toBe('Qatar closed lower, India was flat. The UAE is down so far.');
  });
  test('before anything opens, it names the day of the last closes', () => {
    expect(sentence(at('2026-12-17T06:00')).head).toBe('On Wednesday, Qatar and the UAE closed lower, India was flat.');
  });
  test('on a Friday, Qatar is closed', () => {
    const l = at('2026-12-18T15:00', { Qatar: [-0.12, '2026-12-17'], Dubai: [-0.4, '2026-12-18'], 'Abu Dhabi': [-0.2, '2026-12-18'], India: [0.6, '2026-12-18'] });
    expect(sentence(l).head).toBe('The UAE closed lower, India closed higher. Qatar is closed today.');
  });
  test('when Dubai and Abu Dhabi part ways they are named apart', () => {
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, Dubai: 0.4 })).head).toBe('Qatar and Abu Dhabi closed lower, Dubai closed higher, India was flat.');
  });
  test('a market with late prices is not named', () => {
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, Dubai: [-0.31, '2026-12-17', 'late'] })).head).toBe('Qatar and Abu Dhabi closed lower, India was flat.');
  });
  test('a market whose close has not come in yet is not named', () => {
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, Qatar: [-0.2, '2026-12-16'] })).head).toBe('The UAE closed lower, India was flat.');
  });
  test('with every market late, it says so', () => {
    const late = Object.fromEntries((['Qatar', 'Dubai', 'Abu Dhabi', 'India'] as Name[]).map(m => [m, [-1, '2026-12-17', 'late']]));
    expect(sentence(at('2026-12-17T19:18', late)).head).toBe('No new prices yet. These are the last closes.');
  });
  test.each([[0.049, 'India was flat.'], [0.051, 'India closed higher.'], [-0.051, 'India closed lower.']])('an index move of %s%%', (pct, end) => {
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, India: pct })).head.endsWith(end)).toBe(true);
  });
  test('a market that has not opened yet says when it will', () => {
    expect(sentence(at('2026-12-17T09:10', { Dubai: -0.1, 'Abu Dhabi': -0.3, India: 0.3 })).head)
      .toBe('The UAE is down, India is up so far. Qatar opens at 09:30.');
  });
  test('on a Saturday each group of closes gets its own day', () => {
    const l = at('2026-12-19T12:00', { Qatar: [-0.12, '2026-12-17'], Dubai: [-0.4, '2026-12-18'], 'Abu Dhabi': [-0.2, '2026-12-18'], India: [0.6, '2026-12-18'], USA: [-1, '2026-12-18'] });
    expect(sentence(l)).toEqual({ head: 'On Friday, the UAE closed lower, India closed higher. On Thursday, Qatar closed lower.', sub: 'Wall Street closed 1.00% lower.' });
  });
  test('a change across a missing close names the day it is measured from', () => {
    // Monday evening. Friday's Dubai close was never saved, so Dubai's change runs from Thursday's close.
    const l = at('2026-12-21T16:30', { Qatar: [-0.2, '2026-12-21'], Dubai: [-0.5, '2026-12-21'], 'Abu Dhabi': [-0.3, '2026-12-21'], India: [0.2, '2026-12-21'] });
    l.quotes['DFMGI.AE'].since = '2026-12-17';
    expect(sentence(l).head).toBe('Qatar and Abu Dhabi closed lower, India closed higher, Dubai closed lower than on Thursday.');
    l.now = Date.parse('2026-12-21T12:00+03:00');
    expect(sentence(l).head).toBe('Qatar and Abu Dhabi are down, India is up so far. Dubai is down since Thursday’s close.');
  });
  test('markets measured from the same earlier day share one phrase', () => {
    // A Friday evening on which Thursday's UAE closes were never saved.
    const l = at('2026-12-18T20:30', { Qatar: [-0.12, '2026-12-17'], Dubai: [-0.4, '2026-12-18'], 'Abu Dhabi': [-0.2, '2026-12-18'], India: [0.6, '2026-12-18'] });
    l.quotes['DFMGI.AE'].since = l.quotes['FADGI.FGI'].since = '2026-12-16';
    expect(sentence(l).head).toBe('India closed higher, the UAE closed lower than on Wednesday. Qatar is closed today.');
    l.now = Date.parse('2026-12-18T12:00+03:00');
    expect(sentence(l).head).toBe('India is up so far. The UAE is down since Wednesday’s close. Qatar is closed today.');
  });
  test('Wall Street across a missing close names the day', () => {
    const l = at('2026-12-17T19:18', EVENING);
    l.quotes['^GSPC'].since = '2026-12-15';
    expect(sentence(l).sub).toBe('Wall Street is still trading, up 2.45% since Tuesday’s close.');
    l.now = Date.parse('2026-12-18T10:00+03:00');
    expect(sentence(l).sub).toBe('Wall Street closed 2.45% higher than on Tuesday.');
  });
  test('Wall Street flat, or late', () => {
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, USA: 0.02 })).sub).toBe('Wall Street is still trading, flat so far.');
    expect(sentence(at('2026-12-17T19:18', { ...EVENING, USA: [2, '2026-12-17', 'late'] })).sub).toBe('');
  });
});
