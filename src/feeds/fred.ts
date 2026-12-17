import { FeedDown, get } from './http.ts';

const SOURCE = 'St. Louis Fed';

/** The newest published S&P 500 close. FRED writes a dot for days it has not published. */
export function lastFred(body: unknown): { date: string; close: number } {
  const rows = (body as any)?.observations;
  const row = Array.isArray(rows) ? rows.find(o => o?.value && Number.isFinite(Number(o.value))) : null;
  if (!row) throw new FeedDown(SOURCE, 200);
  return { date: row.date, close: Number(row.value) };
}

export const fetchFred = async (key: string, f: typeof fetch) =>
  lastFred(await get(SOURCE,
    `https://api.stlouisfed.org/fred/series/observations?series_id=SP500&file_type=json&sort_order=desc&limit=10&api_key=${encodeURIComponent(key)}`, f));
