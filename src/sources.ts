import { lastSession } from './calendar.ts';
import { YAHOO, type Deps } from './prices.ts';
import { overdue } from './property/manual.ts';
import { newestChecks, periods, rates, type Quote } from './store.ts';
import { MARKETS, type Market } from './types.ts';

/** One line of the Sources page. `latest` is a date or a period; `asOf` adds the minute where there is one. */
export type SourceRow = {
  what: string; source: string; check: string;
  latest: string | null; asOf: number | null;
  state: 'ok' | 'late' | 'waiting' | 'down'; note: string;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const FED = 'St. Louis Fed';

/**
 * Builds the ten lines, and says since when Yahoo has been silent about each market.
 * Prices read before that moment are not up to date, whatever they looked like then.
 */
export async function sources(d: Deps, list: Quote[], market: Map<string, Market>): Promise<{ rows: SourceRow[]; silentSince: Partial<Record<Market, number>> }> {
  const [log, through, money] = await Promise.all([
    newestChecks(d.db, [...MARKETS.flatMap(m => [[`close:${m}`, YAHOO], [`live:${m}`, YAHOO]] as [string, string][]), ['sp500', FED]]),
    periods(d.db), rates(d.db),
  ]);
  const silentSince: Partial<Record<Market, number>> = {};
  const prices = (m: Market): Pick<SourceRow, 'latest' | 'asOf' | 'state' | 'note'> => {
    const newest = log.filter(c => c.job.endsWith(`:${m}`)).sort((a, b) => b.at - a.at)[0];
    if (newest && !newest.ok && newest.detail.includes('is not responding')) silentSince[m] = newest.at;
    const mine = list.filter(q => market.get(q.symbol) === m), last = mine.sort((a, b) => b.asOf - a.asOf)[0];
    const latest = last?.session ?? null, asOf = last?.asOf ?? null, want = lastSession(m, d.now());
    if (silentSince[m] && mine.every(q => q.fetchedAt < silentSince[m]!)) return { latest, asOf, state: 'down', note: `${YAHOO} is not responding` };
    if (!latest) return { latest, asOf, state: 'waiting', note: 'No prices yet' };
    if (latest < want.date && d.now() > want.open + 3600_000) return { latest, asOf, state: 'late', note: `Nothing yet for ${short(want.date)}` };
    return { latest, asOf, state: 'ok', note: '' };
  };
  const homes = (key: 'dubai' | 'india' | 'abuDhabi'): Pick<SourceRow, 'latest' | 'asOf' | 'state' | 'note'> => {
    const latest = through.get(key) ?? null;
    if (!latest) return { latest, asOf: null, state: 'waiting', note: 'Not loaded yet' };
    const late = overdue(key, latest, new Date(d.now()).toISOString().slice(0, 10));
    return { latest, asOf: null, state: late ? 'late' : 'ok', note: late ? 'Overdue' : '' };
  };

  const fed = log.find(c => c.job === 'sp500'), day = fed?.detail.match(/\d{4}-\d\d-\d\d/)?.[0];
  const sp500 = !d.fredKey ? `${FED}, once its free key is added`
    : !fed || !day ? `${FED}, next day`
    : fed.ok ? `${FED}, next day. Last matched ${short(day)}` : `${FED}, next day. ${short(day)} did not match`;

  return {
    silentSince,
    rows: [
      { what: 'India shares, NIFTY, Sensex', source: YAHOO, check: 'None yet', ...prices('India') },
      { what: 'Qatar shares and index', source: YAHOO, check: 'None yet', ...prices('Qatar') },
      { what: 'Dubai shares and index', source: YAHOO, check: 'Dubai Financial Market, after sign-up', ...prices('Dubai') },
      { what: 'Abu Dhabi index', source: YAHOO, check: 'The exchange, after sign-up', ...prices('Abu Dhabi') },
      { what: 'Abu Dhabi shares', source: 'Abu Dhabi Securities Exchange', check: 'None', latest: null, asOf: null, state: 'waiting', note: 'Waiting for the free exchange sign-up' },
      { what: 'USA shares and indexes', source: YAHOO, check: sp500, ...prices('USA') },
      {
        what: 'Exchange rates', source: `Central banks for the riyal and dirham, ${YAHOO} for the rupee`, check: 'Rupee held if it moves more than 5%',
        latest: money.INR?.date ?? null, asOf: null, state: money.INR ? 'ok' : 'waiting', note: money.INR ? '' : 'No rupee rate yet',
      },
      { what: 'Dubai homes', source: 'Data Dubai, from Dubai Land Department records', check: 'Yearly sales count against the official total', ...homes('dubai') },
      { what: 'India homes', source: 'National Housing Bank', check: 'Official, none needed', ...homes('india') },
      { what: 'Abu Dhabi homes', source: 'Abu Dhabi Real Estate Centre', check: 'Official, none needed', ...homes('abuDhabi') },
    ],
  };
}
