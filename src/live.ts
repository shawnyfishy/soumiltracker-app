import { localDate, sessionOn } from './calendar.ts';
import { readMarket, type Deps } from './prices.ts';
import { claim, closedThrough } from './store.ts';
import { MARKETS } from './types.ts';

const EVERY = 5 * 60_000;
/** Yahoo runs about 15 minutes behind, so a price is final only this long after the close. */
const SETTLED = 20 * 60_000;

/** Reads each market that is trading, or whose close is not saved yet, at most once every 5 minutes whoever asks. */
export async function refresh(d: Deps): Promise<void> {
  if (d.frozen) return;
  const now = d.now(), closed = await closedThrough(d.db);
  await Promise.all(MARKETS.map(async m => {
    const session = sessionOn(m, localDate(m, now));
    if (!session || now < session.open || (now >= session.close && closed[m] === session.date)) return;
    if (await claim(d.db, `refresh:${m}`, EVERY, now)) await readMarket(d, m, session, now >= session.close + SETTLED);
  }));
}
