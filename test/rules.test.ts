import { describe, expect, test } from 'vitest';
import { parseChart, parseSpark, type RawBar, type Reading } from '../src/feeds/yahoo.ts';
import { agrees, change, cleanBars, feedMatches, judge, LIMIT, type Close } from '../src/rules.ts';
import { json } from './fixtures.ts';

const bar = (date: string, close: number | null, volume: number | null): RawBar => ({ date, close, volume });
const saved = (date: string, close: number): Close => ({ date, close, volume: 1 });
const qnb = async () => cleanBars(parseChart(await json('chart-QNBK.QA-1y-1d.json')).bars);

describe('cleaning Yahoo’s past days', () => {
  test('drops the 4 days Yahoo copied and the 1 it left empty from a year of QNB', async () => {
    const kept = await qnb();
    expect(kept.length).toBe(244);
    expect(kept.some(b => b.date === '2026-12-13')).toBe(false);
  });
  test('keeps a day whose price did not change but which really traded', () => {
    expect(cleanBars([bar('2026-01-05', 10, 500), bar('2026-01-06', 10, 700)]).length).toBe(2);
  });
  test('drops every copy when several days in a row are copied', () => {
    const b = [bar('2026-05-25', 10, 5), bar('2026-05-26', 10, 0), bar('2026-05-27', 10, 0), bar('2026-05-28', 11, 9)];
    expect(cleanBars(b).map(x => x.date)).toEqual(['2026-05-25', '2026-05-28']);
  });
  test('sees a copy across an empty day', () => {
    const b = [bar('2026-05-25', 10, 5), bar('2026-05-26', null, null), bar('2026-05-27', 10, 0)];
    expect(cleanBars(b).map(x => x.date)).toEqual(['2026-05-25']);
  });
  test('keeps a day with no volume when the price moved', () => {
    expect(cleanBars([bar('2026-01-05', 10, 500), bar('2026-01-06', 10.4, 0)]).length).toBe(2);
  });
  test('drops a close of zero', () => expect(cleanBars([bar('2026-01-05', 0, 10)])).toEqual([]));
});

describe('the daily change', () => {
  test('QNB on 17 December fell 2.03%, not the 3.48% Yahoo says', async () => {
    expect(change(18.3, await qnb(), 'Qatar', '2026-12-17')).toEqual({ pct: expect.closeTo(-2.034, 3), since: null });
  });
  test('says since when, if the session before was missed', () => {
    const c = change(14.4, [saved('2026-12-16', 14), saved('2026-12-17', 14.2)], 'Dubai', '2026-12-21');
    expect(c).toEqual({ pct: expect.closeTo(1.408, 3), since: '2026-12-17' });
  });
  test('a weekend is not a missed session', () => {
    expect(change(19, [saved('2026-12-17', 18.3)], 'Qatar', '2026-12-20').since).toBeNull();
  });
  test('gives no figure when nothing is saved', () => {
    expect(change(5, [], 'Dubai', '2026-12-21')).toEqual({ pct: null, since: null });
  });
  test('never compares a price with itself', () => {
    expect(change(18.3, [saved('2026-12-17', 18.3)], 'Qatar', '2026-12-17').pct).toBeNull();
  });
});

describe('judging a price before it is shown', () => {
  const at = Date.parse('2026-12-17T10:40Z');
  const reading = async (edit: Partial<Reading> = {}): Promise<Reading> =>
    ({ ...parseSpark(await json('spark-qatar-1d-5m.json'), 'Asia/Qatar').get('QNBK.QA')!, asOf: at, ...edit });
  const want = { symbol: 'QNBK.QA', currency: 'QAR', market: 'Qatar', session: '2026-12-17', kind: 'share', previous: 18.68, held: null, readAt: at } as const;
  const up = (pct: number) => 18.68 * (1 + pct / 100);

  test('a normal price is ok', async () => expect(judge(await reading(), want).state).toBe('ok'));
  test('another symbol is wrong', async () => expect(judge(await reading({ symbol: 'QNBC' }), want).state).toBe('wrong'));
  test('another currency is wrong', async () => expect(judge(await reading({ currency: 'USD' }), want).state).toBe('wrong'));
  test('a price of zero is wrong', async () => expect(judge(await reading({ price: 0 }), want).state).toBe('wrong'));
  test('a price from an earlier day is late', async () => expect(judge(await reading({ date: '2026-12-16' }), want).state).toBe('late'));
  test('a price from a later day than the session is wrong', async () => expect(judge(await reading({ date: '2026-12-18' }), want).state).toBe('wrong'));
  test('a share that has not traded today is late', async () => expect(judge(await reading({ volume: 0 }), want).state).toBe('late'));
  test('an index without a volume is ok', async () => expect(judge(await reading({ volume: 0 }), { ...want, kind: 'index' }).state).toBe('ok'));
  test.each([[16.1, 'checking'], [-16.1, 'checking'], [15.9, 'ok'], [-15.9, 'ok']] as const)(
    'a Gulf move of %d%% is %s', async (pct, state) => expect(judge(await reading({ price: up(pct) }), want)).toMatchObject({ state }));
  test('the limits are 16% in the Gulf, 21% in India and 30% in the USA', () => {
    expect(LIMIT).toEqual({ Qatar: 16, Dubai: 16, 'Abu Dhabi': 16, India: 21, USA: 30 });
  });
  test('a held price is accepted when a second reading 5 minutes later agrees', async () => {
    const held = { price: up(16.8), at: at - 5 * 60_000 };
    expect(judge(await reading({ price: up(16.1) }), { ...want, held }).state).toBe('ok');
  });
  test('1 minute later is too soon to count as a second reading', async () => {
    const held = { price: up(16.1), at: at - 60_000 };
    expect(judge(await reading({ price: up(16.1) }), { ...want, held }).state).toBe('checking');
  });
  test('a second reading that is somewhere else entirely is held again', async () => {
    const held = { price: up(40), at: at - 60 * 60_000 };
    expect(judge(await reading({ price: up(16.1) }), { ...want, held }).state).toBe('checking');
  });
  test('after the close the price keeps its time, so what counts is when we read it', async () => {
    const held = { price: up(16.1), at };
    const again = await reading({ price: up(16.1) });
    expect(judge(again, { ...want, held, readAt: at + 2 * 3600_000 }).state).toBe('ok');
    expect(judge(again, { ...want, held, readAt: at + 60_000 }).state).toBe('checking');
  });
  test('a huge move that was confirmed is shown with a warning', async () => {
    const held = { price: up(-40), at: at - 5 * 60_000 };
    expect(judge(await reading({ price: up(-40) }), { ...want, held })).toEqual({
      state: 'ok', reason: 'An unusually large move. The company may have split its shares or issued bonus shares.',
    });
  });
  test('the first price ever seen has nothing to be compared with, so it is ok', async () => {
    expect(judge(await reading(), { ...want, previous: null }).state).toBe('ok');
  });
  test('every state but ok gives a reason in words', async () => {
    for (const r of [await reading({ currency: 'USD' }), await reading({ date: '2026-12-16' }), await reading({ price: up(50) })])
      expect(judge(r, want).reason.length).toBeGreaterThan(10);
    expect(judge(await reading(), want).reason).toBe('');
  });
});

test('two sources agree within 0.1%', () => {
  expect(agrees(1000, 1000.9)).toBe(true);
  expect(agrees(1000, 1001.1)).toBe(false);
});

describe('does Yahoo’s last close still match ours', () => {
  const feed = [bar('2026-12-15', 18.96, null), bar('2026-12-16', 18.68, null), bar('2026-12-17', 18.3, null)];
  test('match', () => expect(feedMatches(feed, [saved('2026-12-16', 18.68)], '2026-12-17')).toBe('match'));
  test('differs', () => expect(feedMatches(feed, [saved('2026-12-16', 18.72)], '2026-12-17')).toBe('differs'));
  test('a day Yahoo copied proves nothing', () => {
    const copied = [bar('2026-12-10', 19.35, null), bar('2026-12-13', 19.35, null), bar('2026-12-14', 19, null)];
    expect(feedMatches(copied, [saved('2026-12-13', 18.97)], '2026-12-14')).toBe('no evidence');
  });
  test('a day we never saved proves nothing', () => expect(feedMatches(feed, [saved('2026-12-15', 18.96)], '2026-12-17')).toBe('no evidence'));
  test('an empty answer proves nothing', () => expect(feedMatches([], [], '2026-12-17')).toBe('no evidence'));
});
