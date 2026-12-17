import { localDate, sessionOn } from './calendar.ts';
import { readMarket, type Deps } from './prices.ts';
import { claim, claimed, closedThrough } from './store.ts';
import { MARKETS } from './types.ts';

const EVERY = 5 * 60_000;
/** Yahoo runs about 15 minutes behind, so a price is final only this long after the close. */
const SETTLED = 20 * 60_000;

/** Reading all five markets in one visit could pass Cloudflare's 10 ms, so the page comes back for the rest. */
const PER_VISIT = 2;

/**
 * Reads each market that is trading, or whose close is not saved yet, at most once every 5 minutes whoever asks.
 * Returns true when more markets are waiting to be read.
 */
export async function refresh(d: Deps): Promise<boolean> {
  if (d.frozen) return false;
  const now = d.now(), [closed, asked] = await Promise.all([closedThrough(d.db), claimed(d.db, 'refresh:')]);
  const due = MARKETS.flatMap(m => {
    const session = sessionOn(m, localDate(m, now));
    if (!session || !(m in closed) || now < session.open || (now >= session.close && closed[m] === session.date)) return [];
    return now - (asked.get(m) ?? 0) >= EVERY ? [{ m, session }] : [];
  });
  await Promise.all(due.slice(0, PER_VISIT).map(async ({ m, session }) => {
    if (await claim(d.db, `refresh:${m}`, EVERY, now)) await readMarket(d, m, session, now >= session.close + SETTLED);
  }));
  return due.length > PER_VISIT;
}
