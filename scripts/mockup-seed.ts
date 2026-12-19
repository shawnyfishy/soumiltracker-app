// Fills a database with the prices the approved mockup was drawn from (17 December 2026, 19:18 in Doha).
// Used by the tests and by `npm run seed` for this PC. Never run against the real app.
import type { Db } from '../src/db.ts';
import { INDEXES, START } from '../src/list.ts';
import { follow, putBlob, rebuild, saveCloses, saveQuotes, saveRates, setStars, type QuoteRow } from '../src/store.ts';
import { MARKETS } from '../src/types.ts';

export const TAKEN = Date.parse('2026-12-17T16:18:00Z');
const TODAY = '2026-12-17', MIDNIGHT = Date.parse('2026-12-17T00:00:00+03:00'), SOURCE = 'Yahoo Finance';
type Day = { t: number[]; v: number[]; o: number; h: number; l: number };

export async function seedFromMockup(db: Db, D: any, homes: { dubai: string; india: string; abuDhabi: string }): Promise<void> {
  const shares = (D.shares as any[]).map(s => {
    const i = START.find(x => x.code === s.s);
    if (!i) throw new Error(`${s.s} is not in the starting list`);
    return { s, i };
  });
  for (const { i } of shares) await follow(db, i);
  for (const i of INDEXES) await follow(db, i);

  const closes = [], quotes: QuoteRow[] = [];
  const quote = (symbol: string, p: number, day: Day, volume: number | null): QuoteRow => {
    const points = day.t.map((t, k): [number, number] => [Math.round(MIDNIGHT + t * 3600_000), day.v[k]]);
    return {
      symbol, session: TODAY, price: p, first: day.o, high: day.h, low: day.l, volume, points,
      asOf: points.at(-1)?.[0] ?? TAKEN, fetchedAt: TAKEN, state: 'ok', reason: '', held: null,
    };
  };
  // Every market but the USA had closed by 19:18. A day's volume is not in the mockup, so its usual day stands in.
  const done = (m: string, date: string) => date < TODAY || m !== 'USA';
  for (const { s, i } of shares) {
    (D.cal[s.m] as string[]).forEach((date, k) => {
      if (s.h[k] !== null && done(s.m, date)) closes.push({ symbol: i.symbol, date, close: s.h[k], volume: date < TODAY ? s.a : s.q, source: SOURCE });
    });
    quotes.push(quote(i.symbol, s.p, s.day, s.q));
  }
  for (const x of D.idx as any[]) {
    const i = INDEXES.find(i => i.code === x.k)!;
    if (x.h) (x.h.d as string[]).forEach((date, k) => done(x.m, date) && closes.push({ symbol: i.symbol, date, close: x.h.v[k], volume: null, source: SOURCE }));
    else closes.push({ symbol: i.symbol, date: '2026-12-16', close: x.v, volume: null, source: SOURCE });
    quotes.push(quote(i.symbol, x.p, x.day, null));
  }
  for (let k = 0; k < closes.length; k += 2000) await saveCloses(db, closes.slice(k, k + 2000));
  await saveQuotes(db, quotes);
  await saveRates(db, [
    { currency: 'USD', date: TODAY, rate: 3.64 }, { currency: 'AED', date: TODAY, rate: 3.64 / 3.6725 }, { currency: 'INR', date: TODAY, rate: D.fx.INR.r },
  ]);
  for (const [k, body] of Object.entries(homes)) await putBlob(db, 'property:' + k, body);
  await setStars(db, ['QNBK.QA', 'EMAAR.AE', 'RELIANCE.NS', 'AAPL', 'NVDA']);
  for (const m of MARKETS) await rebuild(db, m);
}
