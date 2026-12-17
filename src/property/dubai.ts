import { localDate } from '../calendar.ts';
import { file } from '../feeds/http.ts';
import type { Deps } from '../prices.ts';
import { blob, log, periods, putBlob } from '../store.ts';
import { columns } from './csv.ts';

export const DATA_DUBAI = 'Data Dubai';
const HOME = 'https://raw.githubusercontent.com/datadubai/dubai-real-estate-dld/main/data/';
const FILES = {
  communities: 'communities', bedrooms: 'community_bedrooms', monthly: 'community_monthly',
  marketMonthly: 'market_monthly', marketBedrooms: 'market_bedrooms', marketYearly: 'market_yearly',
};
type Files = Record<keyof typeof FILES, string>;

/** Homes sold in a year, as published by Dubai Land Department. Add each year once its total is out. */
const OFFICIAL: Record<string, number> = { 2025: 214_912 };

/** Prices are dirhams, sizes are sq ft, `y` is the change in % between two full years. */
export type Bed = { n: string; k: number; price: number | null; psf: number | null; size: number | null; rent: number | null; y: number | null };
export type Area = {
  n: string; p: number; y: number | null; k: number; price: number | null; rent: number | null;
  /** Yearly rent as % of price, for homes of the same size. */
  yl: number | null;
  /** % of sales made before the home was built. */
  off: number | null;
  h: [month: string, psf: number][]; b: Bed[];
};
export type Dubai = {
  /** The newest full month. */
  through: string;
  yearChange: number; average12: number;
  areas: Area[]; beds: Bed[];
  city: [month: string, median: number, q1: number, q3: number, sales: number][];
  sales: Record<string, number>;
};

const KEEP = new Set(['DAMAC', 'DMCC', 'JBR', 'MBR', 'IMPZ']);
const NAMES: Record<string, string> = {
  'City Of Arabia': 'City of Arabia', 'Down Town Jabal Ali': 'Downtown Jebel Ali', Liwan1: 'Liwan 1', 'Arabian Ranches - 1': 'Arabian Ranches 1',
  'Hadaeq Sheikh Mohammed Bin Rashid - Disrict 7': 'Hadaeq Sheikh Mohammed Bin Rashid, District 7',
  'Hadaeq Sheikh Mohammed Bin Rashid - District 7': 'Hadaeq Sheikh Mohammed Bin Rashid, District 7',
  'Mohammed Bin Rashid Al Maktoum City -District -1 Community': 'Mohammed Bin Rashid City, District 1',
  'Mohammed Bin Rashid Al Maktoum District 11': 'Mohammed Bin Rashid City, District 11',
  'Dubai Hills - Maple 1': 'Dubai Hills, Maple 1', 'Dubai Hills - Maple 2': 'Dubai Hills, Maple 2', 'Dubai Hills - Maple 3': 'Dubai Hills, Maple 3',
  'Dubai International Financial Center': 'Dubai International Financial Centre',
};
function areaName(raw: string): string {
  const s = raw.replace('DownTown', 'Downtown').replace('Jumeriah Beach Residence - JBR', 'Jumeirah Beach Residence')
    .split(/\s+/).map(w => (/^[A-Z]{2,}$/.test(w) && !KEEP.has(w) ? w[0] + w.slice(1).toLowerCase() : w)).join(' ');
  return NAMES[s] ?? s;
}

const SIZES: Record<string, string> = { Studio: 'Studio', '1 B/R': '1 bed', '2 B/R': '2 bed', '3 B/R': '3 bed', '4 B/R': '4 bed', '5 B/R': '5 bed' };
const BED = ['code', 'n', 'price_median', 'psf_median', 'sqft_median', 'rent_median', 'yield_pct', 'quality'];
const number = (s: string, digits = 0) => (s === '' ? null : Number(Number(s).toFixed(digits)));
const bed = ([code, n, price, psf, size, rent, y]: string[]): Bed =>
  ({ n: SIZES[code], k: Number(n), price: number(price), psf: number(psf), size: number(size), rent: number(rent), y: number(y, 1) });

const monthsBefore = (month: string, n: number) => {
  const all = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 - n;
  return `${Math.floor(all / 12)}-${String((all % 12) + 1).padStart(2, '0')}`;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/**
 * Turns the six files into what the screens need, or throws with the reason they cannot be trusted.
 * The month still in progress is left out, and the yearly change compares two full 12-month periods:
 * sales keep being registered for months, so one month against another misleads.
 */
export function buildDubai(f: Files, today: string): Dubai {
  const sales = Object.fromEntries(columns('market_yearly', f.marketYearly, ['year', 'n']).map(([year, n]) => [year, Number(n)]));
  for (const [year, official] of Object.entries(OFFICIAL))
    if (!(Math.abs(sales[year] / official - 1) <= 0.03))
      throw new Error(`${year} has ${thousands(sales[year] ?? 0)} sales here and ${thousands(official)} in the official total`);

  const exact = columns('market_monthly', f.marketMonthly, ['month', 'median', 'q1', 'q3', 'n_sales'])
    .filter(r => r[0] < today.slice(0, 7) && r[1] !== '').sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const through = exact.at(-1)?.[0];
  if (!through) throw new Error('market_monthly has no full month');
  const median = new Map(exact.map(r => [r[0], Number(r[1])]));
  const year = (from: number) => mean(Array.from({ length: 12 }, (_, i) => {
    const m = monthsBefore(through, from + i), v = median.get(m);
    if (v === undefined) throw new Error(`${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)} is missing`);
    return v;
  }));
  const average12 = year(0);

  const from = monthsBefore(through, 35), history = new Map<string, [string, number][]>();
  for (const [slug, month, value] of columns('community_monthly', f.monthly, ['community_slug', 'month', 'median'])) {
    if (month < from || month > through || value === '') continue;
    const list = history.get(slug);
    if (list) list.push([month, number(value)!]); else history.set(slug, [[month, number(value)!]]);
  }
  const beds = new Map<string, Bed[]>();
  for (const [slug, ...r] of columns('community_bedrooms', f.bedrooms, ['community_slug', ...BED])) {
    if (r[7] !== 'ok' || !SIZES[r[0]]) continue;
    const list = beds.get(slug);
    if (list) list.push(bed(r)); else beds.set(slug, [bed(r)]);
  }
  const areas = columns('communities', f.communities, ['slug', 'name', 'n', 'quality', 'psf_median', 'psf_yoy', 'price_median', 'rent_median', 'yield_pct', 'offplan_share'])
    .filter(([slug, , , quality, psf]) => quality === 'ok' && psf !== '' && (history.get(slug)?.length ?? 0) >= 7)
    .map(([slug, name, n, , psf, y, price, rent, yl, off]): Area => ({
      n: areaName(name), p: number(psf)!, y: number(y, 1), k: Number(n), price: number(price), rent: number(rent), yl: number(yl, 1), off: number(off),
      h: history.get(slug)!, b: beds.get(slug) ?? [],
    })).sort((a, b) => b.k - a.k);
  if (areas.length < 60) throw new Error(`Only ${areas.length} areas came through, so part of a file is missing`);

  return {
    through, yearChange: (average12 / year(12) - 1) * 100, average12: Math.round(average12), areas,
    beds: columns('market_bedrooms', f.marketBedrooms, BED).filter(r => SIZES[r[0]]).map(bed),
    city: exact.map(([month, m, q1, q3, n]) => [month, number(m, 2)!, number(q1)!, number(q3)!, Number(n)]),
    sales,
  };
}

/** Reads the files if any of them changed. The saved ETags are what makes the weekly file cost nothing on the other days. */
export async function importDubai({ db, fetch, now }: Deps): Promise<'unchanged' | 'saved' | 'refused'> {
  const names = Object.keys(FILES) as (keyof Files)[];
  const tags: Record<string, string> = JSON.parse((await blob(db, 'etags:dubai')) ?? '{}');
  const read = (k: keyof Files, tag?: string) => file(DATA_DUBAI, `${HOME}${FILES[k]}.csv`, fetch, tag);
  let got = await Promise.all(names.map(k => read(k, tags[k])));
  if (got.every(g => g === 'unchanged')) {
    await log(db, 'daily', DATA_DUBAI, true, 'No new figures', now());
    return 'unchanged';
  }
  got = await Promise.all(got.map((g, i) => (g === 'unchanged' ? read(names[i]) : g)));
  const of = (pick: 'text' | 'etag') => Object.fromEntries(names.map((k, i) => [k, (got[i] as { text: string; etag: string })[pick]]));
  try {
    const d = buildDubai(of('text') as Files, localDate('Dubai', now())), last = (await periods(db)).get('dubai');
    if (last && d.through < last) throw new Error(`The new file stops at ${d.through}, before the saved figures`);
    await putBlob(db, 'property:dubai', JSON.stringify(d));
    await putBlob(db, 'etags:dubai', JSON.stringify(of('etag')));
    await log(db, 'daily', DATA_DUBAI, true, `${d.areas.length} areas through ${d.through}`, now());
    return 'saved';
  } catch (e) {
    await log(db, 'daily', DATA_DUBAI, false, e instanceof Error ? e.message : String(e), now());
    return 'refused';
  }
}
