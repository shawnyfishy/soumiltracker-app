import { ensureTables } from './db.ts';
import { INDEXES, START } from './list.ts';
import type { Deps } from './prices.ts';
import { parseAbuDhabi, parseIndia } from './property/manual.ts';
import { addStartingList, log, saveNewer } from './store.ts';

// What a new, empty database needs before the first page: the tables, the starting list of shares, and the India
// and Abu Dhabi home figures from data/*.csv, which the build packs into the app. A year of closes for each share
// comes after, a few at a time (fillHistory in jobs.ts), so the first page does not wait for it.

/** The two CSV files, as text. */
export type Homes = { india: string; abuDhabi: string };

export async function start({ db }: Deps, homes?: Homes): Promise<void> {
  await ensureTables(db);
  await addStartingList(db, [...INDEXES, ...START]);
  if (!homes) return;
  // The build refuses a file it cannot read, so this is a second line of defence: a bad file costs its own
  // figures, never the prices or the timed jobs.
  for (const [key, name, read] of [['india', 'India', () => parseIndia(homes.india)], ['abuDhabi', 'Abu Dhabi', () => parseAbuDhabi(homes.abuDhabi)]] as const) {
    try {
      await saveNewer(db, 'property:' + key, JSON.stringify(read()));
    } catch (e) {
      console.error(e);
      await log(db, 'start', 'This app', false, `The ${name} home figures packed into the app could not be read: ${e instanceof Error ? e.message : e}`);
    }
  }
}
