import { localDate, sessionOn } from './calendar.ts';
import { fetchFred } from './feeds/fred.ts';
import { FeedDown, fetchChart, fetchShares, type Chart } from './feeds/yahoo.ts';
import { YAHOO, readMarket, type Deps } from './prices.ts';
import { DATA_DUBAI, importDubai } from './property/dubai.ts';
import { agrees, cleanBars } from './rules.ts';
import { closesBefore, dispute, log, prune, rates, rebuild, saveCloses, saveRates } from './store.ts';
import type { Instrument, Market } from './types.ts';
import type { RawBar } from './feeds/yahoo.ts';
import type { Close } from './rules.ts';

// Riyals for one dollar and dirhams for one dollar. Both are fixed by their central banks, so no feed is asked.
const QAR_PER_USD = 3.64, AED_PER_USD = 3.6725;
const FRED = 'St. Louis Fed', SP500 = '^GSPC';

/** Saves the close of each market, once its session is over. Running it again changes nothing. */
export async function closeJob(d: Deps, markets: Market[]): Promise<void> {
  for (const m of markets) {
    const now = d.now(), session = sessionOn(m, localDate(m, now));
    if (session && now >= session.close) await readMarket(d, m, session, true);
  }
}

/** The closes in a year of bars that are final at `now`: copied days left out, and today only once the market has closed. */
export function finalCloses(i: Instrument, bars: RawBar[], now: number): Close[] {
  const today = localDate(i.market, now), session = sessionOn(i.market, today);
  return cleanBars(bars).filter(b => b.date < today || (b.date === today && session !== null && now >= session.close));
}

/** Saves one year of closes for one share and returns how many. */
export async function loadHistory(d: Deps, i: Instrument, chart?: Chart): Promise<number> {
  const done = finalCloses(i, (chart ?? await fetchChart(i.symbol, '1y', d.fetch)).bars, d.now());
  await saveCloses(d.db, done.map(b => ({ ...b, symbol: i.symbol, source: YAHOO })));
  await rebuild(d.db, i.market);
  return done.length;
}

async function rupee({ db, fetch, now }: Deps): Promise<void> {
  const date = new Date(now()).toISOString().slice(0, 10);
  await saveRates(db, [{ currency: 'USD', date, rate: QAR_PER_USD }, { currency: 'AED', date, rate: QAR_PER_USD / AED_PER_USD }]);
  const r = (await fetchShares(['INR=X'], fetch, 'Europe/London')).get('INR=X');
  if (!r || r.currency !== 'INR' || !(r.price > 0)) return log(db, 'daily', YAHOO, false, 'No rupee rate came back');
  const rate = QAR_PER_USD / r.price, last = (await rates(db)).INR;
  if (last && Math.abs(rate / last.rate - 1) > 0.05)
    return log(db, 'daily', YAHOO, false, `The rupee rate moved more than 5%, from ${last.rate.toFixed(6)} to ${rate.toFixed(6)}, so the old one stays`);
  await saveRates(db, [{ currency: 'INR', date: r.date, rate }]);
  await log(db, 'daily', YAHOO, true, `1 dollar is ${r.price} rupees`);
}

/** Compares our newest S&P 500 close with the one the St. Louis Fed publishes a day later. */
async function sp500({ db, fetch, fredKey }: Deps): Promise<void> {
  if (!fredKey) return;
  const theirs = await fetchFred(fredKey, fetch);
  const after = new Date(Date.parse(theirs.date) + 86_400_000).toISOString().slice(0, 10);
  const ours = (await closesBefore(db, [SP500], after, 1)).get(SP500)!.at(-1);
  if (ours?.date !== theirs.date) return log(db, 'daily', FRED, true, `Nothing new to compare. The newest figure there is for ${theirs.date}`);
  if (agrees(ours.close, theirs.close)) return log(db, 'sp500', FRED, true, `S&P 500 close for ${ours.date} matches: ${theirs.close}`);
  await dispute(db, SP500, ours.date, 'Two sources disagree');
  await rebuild(db, 'USA');
  await log(db, 'sp500', FRED, false, `S&P 500 close for ${ours.date} differs: ${ours.close} here, ${theirs.close} at the St. Louis Fed`);
}

export async function dailyJob(d: Deps): Promise<void> {
  await prune(d.db, d.now() - 90 * 86_400_000);
  // One source failing must not stop the next. Dubai's file is the heaviest, so it goes last.
  for (const [source, step] of [[YAHOO, rupee], [FRED, sp500], [DATA_DUBAI, importDubai]] as const) {
    try {
      await step(d);
    } catch (e) {
      if (!(e instanceof FeedDown)) console.error(e);
      await log(d.db, 'daily', source, false, e instanceof Error ? e.message : String(e));
    }
  }
}

/** The keys are the schedules in wrangler.jsonc, in UTC. Each runs again two hours later to catch what the first run missed. */
export const JOBS: Record<string, (d: Deps) => Promise<void>> = {
  '20 10,12 * * MON-FRI': d => closeJob(d, ['India']),
  '40 10,12 * * SUN-THU': d => closeJob(d, ['Qatar']),
  '20 11,13 * * MON-FRI': d => closeJob(d, ['Dubai', 'Abu Dhabi']),
  '30 21,23 * * MON-FRI': d => closeJob(d, ['USA']),
  '0 4,6 * * *': dailyJob,
};
