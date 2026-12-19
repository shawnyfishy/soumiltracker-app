import { ensureTables } from './db.ts';
import { INDEXES, START } from './list.ts';
import type { Deps } from './prices.ts';
import { parseAbuDhabi, parseIndia } from './property/manual.ts';
import { addStartingList, saveNewer } from './store.ts';

// What a new, empty database needs before the first page: the tables, the starting list of shares, and the India
// and Abu Dhabi home figures from data/*.csv, which the build packs into the app. A year of closes for each share
// comes after, a few at a time (fillHistory in jobs.ts), so the first page does not wait for it.

/** The two CSV files, as text. */
export type Homes = { india: string; abuDhabi: string };

export async function start({ db }: Deps, homes?: Homes): Promise<void> {
  await ensureTables(db);
  await addStartingList(db, [...INDEXES, ...START]);
  if (!homes) return;
  await saveNewer(db, 'property:india', JSON.stringify(parseIndia(homes.india)));
  await saveNewer(db, 'property:abuDhabi', JSON.stringify(parseAbuDhabi(homes.abuDhabi)));
}
