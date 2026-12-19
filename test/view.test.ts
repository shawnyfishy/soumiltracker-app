import { beforeAll, describe, expect, test } from 'vitest';
import { api, type Base, type Live } from '../src/api.ts';
import { buildDubai } from '../src/property/dubai.ts';
import { parseAbuDhabi, parseIndia } from '../src/property/manual.ts';
import { seedFromMockup, TAKEN } from '../scripts/mockup-seed.ts';
import { toView, type View } from '../web/view.ts';
import { emptyDb } from './db.ts';
import { text } from './fixtures.ts';
import mockup from '../design/mockup/data.js?raw';
import indiaCsv from '../data/india.csv?raw';
import abuDhabiCsv from '../data/abu-dhabi.csv?raw';

const D = JSON.parse(mockup.slice(mockup.indexOf('{'), mockup.lastIndexOf('}') + 1));
let v: View, base: Base, live: Live;

beforeAll(async () => {
  const db = await emptyDb(), csv = (n: string) => text(`dubai/${n}.csv`);
  const dubai = buildDubai({
    communities: await csv('communities'), bedrooms: await csv('community_bedrooms'), monthly: await csv('community_monthly'),
    marketMonthly: await csv('market_monthly'), marketBedrooms: await csv('market_bedrooms'), marketYearly: await csv('market_yearly'),
  }, '2026-12-17');
  await seedFromMockup(db, D, { dubai: JSON.stringify(dubai), india: JSON.stringify(parseIndia(indiaCsv)), abuDhabi: JSON.stringify(parseAbuDhabi(abuDhabiCsv)) });
  const d = { db, fetch: (() => { throw new Error('no outside requests'); }) as unknown as typeof fetch, now: () => TAKEN, frozen: true };
  base = await (await api(new Request('http://localhost/api/base'), d)).json() as Base;
  live = await (await api(new Request('http://localhost/api/live'), d)).json() as Live;
  v = toView(base, live);
});

describe('the screens get what the approved mockup had', () => {
  test('the moment, in Doha hours', () => {
    expect([v.today, v.now]).toEqual(['2026-12-17', 19.3]);
  });
  test('every share: price, previous close and history, gaps included', () => {
    expect(v.shares.length).toBe(65);
    for (const s of D.shares) {
      const mine = v.shares.find(x => x.s === s.s)!;
      expect([mine.p, mine.v, mine.h], s.s).toEqual([s.p, s.v, s.h]);
    }
    expect(v.shares.find(x => x.s === 'DU')!.h.filter(x => x === null).length).toBe(1);
  });
  test('the trading days of each market', () => {
    expect(v.cal).toEqual(D.cal);
  });
  test('each index: price, previous close, history and today’s line', () => {
    for (const i of D.idx) {
      const mine = v.idx.find(x => x.k === i.k)!;
      expect([mine.m, mine.n, mine.p, mine.v, mine.h], i.k).toEqual([i.m, i.n, i.p, i.v, i.h]);
      expect(mine.day, i.k).toEqual(i.day);
    }
  });
  test('a share’s day: its line, first price, high, low, volume and usual day', () => {
    for (const s of D.shares) {
      const mine = v.shares.find(x => x.s === s.s)!;
      expect(mine.day, s.s).toEqual(s.day);
      expect([mine.q, mine.a], s.s).toEqual([s.q, s.a]);
    }
  });
  test('the change is our own, and each price carries its condition', () => {
    const q = v.shares.find(x => x.s === 'QNBK')!;
    expect(q.d).toBeCloseTo((18.3 / 18.68 - 1) * 100, 10);
    expect(q).toMatchObject({ id: 'QNBK.QA', state: 'ok', reason: '', since: null, session: '2026-12-17', asOf: expect.any(Number) });
  });
  test('homes, rates and stars', () => {
    expect(v.dubai.length).toBe(86);
    expect(v.india).toEqual(D.india);
    expect(v.city).toEqual(expect.arrayContaining([D.city.at(-1)]));
    expect(v.homes).toMatchObject({ dubai: { through: '2026-11', average12: 1719 }, india: '2026-09-30', abuDhabi: { through: '2026-06-30' } });
    expect(v.fx.INR.r).toBe(D.fx.INR.r);
    expect(v.stars).toEqual(['QNBK.QA', 'EMAAR.AE', 'RELIANCE.NS', 'AAPL', 'NVDA']);
    expect(v.sources.length).toBe(10);
  });
});

describe('what the data is missing', () => {
  test('a share with no price at all is left out and listed', () => {
    const b = structuredClone(base), l = structuredClone(live);
    b.shares.push({ ...b.shares[0], symbol: 'NEW.QA', code: 'NEW' });
    expect(toView(b, l).missing).toEqual(['NEW.QA']);
  });
  test('an index with no price at all is kept with none, so its market still has its index', () => {
    const b = structuredClone(base), l = structuredClone(live);
    for (const s of ['^NSEI', '^BSESN']) { delete b.history[s]; delete l.quotes[s]; }
    const v2 = toView(b, l), india = v2.idx.filter(i => i.m === 'India');
    expect(india.map(i => [i.n, i.p, i.d, i.v, i.session, i.h])).toEqual([['NIFTY 50', null, null, null, null, null], ['Sensex', null, null, null, null, null]]);
    expect(india[0].day.t).toEqual([]);
    expect(v2.missing).toEqual(['^NSEI', '^BSESN']);
  });
  test('a share with closes but no price today shows its last close, marked', () => {
    const l = structuredClone(live);
    delete l.quotes['QNBK.QA'];
    expect(toView(base, l).shares.find(x => x.s === 'QNBK')).toMatchObject({ p: 18.3, v: 18.68, session: '2026-12-17', state: 'late', day: { t: [] } });
  });
  test('a share that stayed quiet carries the day its change counts from', () => {
    const l = structuredClone(live);
    Object.assign(l.quotes['QNBK.QA'], { since: '2026-12-15' });
    expect(toView(base, l).shares.find(x => x.s === 'QNBK')!.since).toBe('2026-12-15');
  });
});
