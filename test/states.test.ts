import { describe, expect, test } from 'vitest';
import { base, note, offline, over, tag } from '../web/note.ts';

// Friday 18 December 2026 in Doha. Thursday's Qatar close was at 13:15 Doha time.
const TODAY = '2026-12-18';
const THU_CLOSE = Date.parse('2026-12-17T10:15Z');
const q = (x: Partial<Parameters<typeof note>[0]>) =>
  ({ state: 'ok', reason: '', session: '2026-12-17', asOf: THU_CLOSE, since: null, d: -2.03, ...x }) as Parameters<typeof note>[0];

describe('the words beside a price', () => {
  test('a good price says nothing', () => {
    expect(note(q({}), TODAY)).toBeNull();
    expect(tag(q({}), TODAY)).toBeNull();
  });
  test('an index with no price at all yet says so, and names no date', () => {
    const x = q({ state: 'late', reason: 'No price yet', session: null, asOf: null, d: null } as any);
    expect(note(x, TODAY)).toBe('No price yet.');
    expect(tag(x, TODAY)).toBeNull();
  });
  test('prices that could not be updated: the last good price and its date, with no source named', () => {
    const x = q({ state: 'late', reason: 'Yahoo Finance is not responding' });
    expect(note(x, TODAY)).toBe('Prices could not be updated. This price is from Thursday 17 December, 13:15.');
    expect(tag(x, TODAY)).toBe('from Thursday');
  });
  test('a price from earlier today gives the time only', () => {
    const x = q({ state: 'late', reason: 'Yahoo Finance is not responding', session: TODAY, asOf: Date.parse('2026-12-18T09:40Z') });
    expect(note(x, TODAY)).toBe('Prices could not be updated. This price is from 12:40.');
    expect(tag(x, TODAY)).toBe('from 12:40');
  });
  test('a held price is the last confirmed one, marked checking', () => {
    const x = q({ state: 'checking', reason: 'The new price is 22.0% away from the last close, so it is being checked' });
    expect(note(x, TODAY)).toBe('The new price is 22.0% away from the last close, so it is being checked. This is the last confirmed price.');
    expect(tag(x, TODAY)).toBe('checking');
  });
  test('two figures that disagree: being confirmed, with no sources mentioned', () => {
    const x = q({ state: 'checking', reason: 'Two sources disagree' });
    expect(note(x, TODAY)).toBe('The latest figure is being confirmed. This is the last confirmed price.');
    expect(tag(x, TODAY)).toBe('checking');
  });
  test('a revised close is being confirmed, with no source named', () => {
    expect(note(q({ state: 'checking', reason: 'Yahoo changed its last close' }), TODAY)).toBe('The last close was revised and is being confirmed. This is the last confirmed price.');
  });
  test('a reason the page does not know is never printed', () => {
    expect(note(q({ state: 'late', reason: 'Yahoo Finance is not responding (429)' }), TODAY)).toBe('Prices could not be updated. This price is from Thursday 17 December, 13:15.');
    expect(note(q({ state: 'checking', reason: 'Some new check on the server' }), TODAY)).toBe('The latest price is being confirmed. This is the last confirmed price.');
    expect(note(q({ state: 'ok', reason: 'Some new note from the server' }), TODAY)).toBeNull();
  });
  test('no price came back for this share', () => {
    expect(note(q({ state: 'late', reason: 'Yahoo Finance sent no price' }), TODAY))
      .toBe('Prices could not be updated. This price is from Thursday 17 December, 13:15.');
  });
  test('no trades yet in this session', () => {
    expect(note(q({ state: 'late', reason: 'It has not traded yet in this session' }), TODAY))
      .toBe('No trades yet today. This price is from Thursday 17 December, 13:15.');
  });
  test('the newest price is an old one', () => {
    expect(note(q({ state: 'late', reason: 'The newest price is from 2026-12-17' }), TODAY))
      .toBe('No newer price yet. This one is from Thursday 17 December, 13:15.');
  });
  test('a price that failed the checks is never shown, and the last good one says so', () => {
    expect(note(q({ state: 'wrong', reason: 'Asked for QNBK.QA and got QNB.QA' }), TODAY))
      .toBe('A newer price could not be confirmed. This one is from Thursday 17 December, 13:15.');
  });
  test('a share with no price yet shows its last close', () => {
    expect(note(q({ state: 'late', reason: 'No new price yet', asOf: null }), TODAY)).toBe('No new price yet. This is the close of Thursday 17 December.');
  });
  test('an unusual move that passed the second reading is explained', () => {
    const reason = 'An unusually large move. The company may have split its shares or issued bonus shares.';
    expect(note(q({ reason }), TODAY)).toBe(reason);
    expect(tag(q({ reason }), TODAY)).toBe('unusual move');
  });
  test('an old price from long ago is dated, not named by weekday', () => {
    expect(tag(q({ state: 'late', reason: 'Yahoo Finance is not responding', session: '2026-12-09', asOf: Date.parse('2026-12-09T10:15Z') }), TODAY)).toBe('from 9 December');
  });
});

describe('what the change counts over', () => {
  test('today’s price moved today', () => expect(over(q({ session: TODAY }), TODAY)).toBe('today'));
  test('an old price says which day it moved', () => {
    expect(over(q({}), '2026-12-19')).toBe('on Thursday');
    expect(over(q({ session: '2026-12-09' }), TODAY)).toBe('on 9 December');
  });
  test('a change across a missing session says since when', () => {
    // Monday 21 December in Dubai, with Friday missing from the free history.
    expect(over(q({ session: '2026-12-21', since: '2026-12-17' }), '2026-12-21')).toBe('since Thursday');
  });
});

describe('the close a change is measured from', () => {
  test('the last session before: the previous close', () => expect(base(q({ session: TODAY }), TODAY)).toBe('Previous close'));
  test('across a missing session: that close, by its day', () => {
    expect(base(q({ session: '2026-12-21', since: '2026-12-17' }), '2026-12-21')).toBe('Close on Thursday');
  });
});

describe('when our own server cannot be reached', () => {
  test('the page says so and how old its prices are', () => {
    expect(offline(Date.parse('2026-12-18T11:05Z'), TODAY)).toBe('You are offline. Prices from 14:05.');
    expect(offline(THU_CLOSE, TODAY)).toBe('You are offline. Prices from Thursday 17 December, 13:15.');
  });
});
