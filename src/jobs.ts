import { localDate, sessionOn } from './calendar.ts';
import { fetchFred } from './feeds/fred.ts';
import { FeedDown, fetchChart, fetchShares, type Chart } from './feeds/yahoo.ts';
import { YAHOO, readMarket, type Deps } from './prices.ts';
import { DATA_DUBAI, importDubai } from './property/dubai.ts';
import { agrees, cleanBars } from './rules.ts';
import { addCloses, claim, claimAt, closesBefore, dispute, log, marketsWithoutHistory, missingHistory, prune, rates, rebuild, saveCloses, saveRates } from './store.ts';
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

/** How many shares a page visit loads history for, and how many are asked for at once. */
export const PER_VISIT_HISTORY = 6;
const DAY = 86_400_000, WEEK = 7 * DAY, HOUR = 3_600_000;

/**
 * Loads a year of closes for up to `most` followed shares that have none older than two weeks. Returns true when
 * more are waiting. On launch day the visits and the timed jobs save today's close before the year comes, so
 * "none at all" would leave most shares without their year. The year only adds days: a saved close stays.
 * A share is asked for at most once a week, because Yahoo keeps no history for some (the Gulf indexes, which
 * stop being asked once their own closes reach back two weeks), and an hour later when Yahoo did not answer.
 */
export async function fillHistory(d: Deps, most: number): Promise<boolean> {
  if (d.frozen) return false;
  const now = d.now(), before = new Date(now - 2 * WEEK).toISOString().slice(0, 10);
  const due = (await missingHistory(d.db, before)).filter(i => i.tried === null || i.tried <= now - WEEK).slice(0, most + 1);
  const missed: string[] = [];
  for (let k = 0; k < Math.min(most, due.length); k += PER_VISIT_HISTORY) {
    await Promise.all(due.slice(k, Math.min(k + PER_VISIT_HISTORY, most)).map(async ({ tried: _, ...i }) => {
      if (!(await claim(d.db, 'history:' + i.symbol, WEEK, now))) return;
      try {
        await addCloses(d.db, i.symbol, finalCloses(i, (await fetchChart(i.symbol, '1y', d.fetch)).bars, now), YAHOO);
        await rebuild(d.db, i.market);
      } catch (e) {
        if (!(e instanceof FeedDown)) console.error(e);
        missed.push(i.symbol);
        await claimAt(d.db, 'history:' + i.symbol, now - WEEK + HOUR);
      }
    }));
  }
  if (missed.length) await log(d.db, 'history', YAHOO, false, `No year of closes came back for ${missed.join(', ')}. Asking again in an hour`);
  return due.length > most;
}

/**
 * Rebuilds the history the screens read for each market that has closes but none. The year of a share is saved
 * before its market is rebuilt, so when the rebuild fails the share counts as loaded and nothing else rebuilds it:
 * on launch day every share stayed off the screens that way. One small read per visit when all is in place.
 * Returns true when it rebuilt one, because the page read the share list alongside this visit and should ask again.
 */
export async function healHistory(d: Deps): Promise<boolean> {
  const missing = await marketsWithoutHistory(d.db);
  for (const m of missing) await rebuild(d.db, m);
  return missing.length > 0;
}

/**
 * Gets the rupee rate on a visit when none is saved: on launch day the daily job has not run yet, and without
 * the rate every rupee figure in riyals would be missing. Asked at most once an hour while Yahoo does not answer.
 */
export async function fillRate(d: Deps): Promise<void> {
  if (d.frozen || (await rates(d.db)).INR) return;
  if (await claim(d.db, 'rate', HOUR, d.now())) await rupee(d);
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
  const history = async (d: Deps) => { await fillHistory(d, Infinity); };
  for (const [source, step] of [[YAHOO, rupee], [YAHOO, history], [FRED, sp500], [DATA_DUBAI, importDubai]] as const) {
    try {
      await step(d);
    } catch (e) {
      if (!(e instanceof FeedDown)) console.error(e);
      await log(d.db, 'daily', source, false, e instanceof Error ? e.message : String(e));
    }
  }
}

export type JobName = 'india' | 'qatar' | 'uae' | 'usa' | 'daily';
/** Each runs twice a day, at the times in src/schedule.ts. */
export const JOBS: Record<JobName, (d: Deps) => Promise<void>> = {
  india: d => closeJob(d, ['India']),
  qatar: d => closeJob(d, ['Qatar']),
  uae: d => closeJob(d, ['Dubai', 'Abu Dhabi']),
  usa: d => closeJob(d, ['USA']),
  daily: dailyJob,
};
