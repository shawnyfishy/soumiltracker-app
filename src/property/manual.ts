// India and Abu Dhabi publish reports, not feeds. A person copies the figures into two small files in data/,
// and these functions check every line before anything is saved.

export type City = { n: string; p: number; y: number; k: number; h: [quarterEnd: string, price: number][] };
export type India = { through: string; cities: City[] };
const MEASURES = ['flatPrices', 'villaPrices', 'flatRents', 'villaRents'] as const;
export type Measure = (typeof MEASURES)[number];
/** Changes in % against the same half-year one year earlier. */
export type AbuDhabi = { through: string; changes: Record<Measure, number> };

function rowsOf(csv: string, head: string): string[][] {
  const [first, ...lines] = csv.trim().split(/\r?\n/);
  if (first !== head) throw new Error(`The first line must be ${head}`);
  const size = head.split(',').length;
  if (!lines.length) throw new Error('There are no figures in the file');
  return lines.map((line, i) => {
    const cells = line.split(',').map(c => c.trim());
    if (cells.length !== size) throw new Error(`Line ${i + 2} has ${cells.length} values, not ${size}`);
    return cells;
  });
}
function numberIn(line: number, name: string, text: string): number {
  if (text === '' || !Number.isFinite(Number(text))) throw new Error(`Line ${line}: ${name} "${text}" is not a number`);
  return Number(text);
}

export function parseIndia(csv: string): India {
  const found = new Map<string, { end: string; price: number; change: number | null; count: number | null }[]>();
  rowsOf(csv, 'city,quarter_end,price_sqft,year_change,valuations').forEach(([city, end, price, change, count], i) => {
    const line = i + 2, list = found.get(city) ?? [];
    if (!/^20\d\d-(03-31|06-30|09-30|12-31)$/.test(end)) throw new Error(`Line ${line}: ${end} is not the last day of a quarter`);
    if (list.some(r => r.end === end)) throw new Error(`Line ${line}: ${city} has ${end} twice`);
    list.push({
      end, price: numberIn(line, 'price_sqft', price),
      change: change === '' ? null : numberIn(line, 'year_change', change), count: count === '' ? null : numberIn(line, 'valuations', count),
    });
    found.set(city, list);
  });
  const through = [...found.values()].flat().map(r => r.end).sort().at(-1)!;
  const cities = [...found].map(([n, list]): City => {
    list.sort((a, b) => (a.end < b.end ? -1 : 1));
    const last = list.at(-1)!;
    if (last.end !== through) throw new Error(`${n} stops at ${last.end}`);
    if (last.change === null) throw new Error(`${n} has no year_change for its newest quarter`);
    if (last.count === null) throw new Error(`${n} has no valuations for its newest quarter`);
    const before = list.find(r => r.end === `${Number(through.slice(0, 4)) - 1}${through.slice(4)}`);
    const own = before && (last.price / before.price - 1) * 100;
    if (own !== undefined && Math.abs(own - last.change) > 0.2) throw new Error(`${n}: ${last.change}% does not fit its own prices, which give ${own.toFixed(1)}%`);
    return { n, p: last.price, y: last.change, k: last.count, h: list.slice(-12).map(r => [r.end, r.price]) };
  });
  return { through, cities: cities.sort((a, b) => b.p - a.p) };
}

export function parseAbuDhabi(csv: string): AbuDhabi {
  const rows = rowsOf(csv, 'measure,period,year_change').map(([measure, period, change], i) => {
    if (!MEASURES.includes(measure as Measure)) throw new Error(`Line ${i + 2}: there is no measure called ${measure}`);
    if (!/^20\d\d-H[12]$/.test(period)) throw new Error(`Line ${i + 2}: ${period} is not a half-year, like 2026-H1`);
    return { measure, period, change: numberIn(i + 2, 'year_change', change) };
  });
  const newest = rows.map(r => r.period).sort().at(-1)!;
  const changes = Object.fromEntries(MEASURES.map(m => {
    const r = rows.find(r => r.measure === m && r.period === newest);
    if (!r) throw new Error(`${m} is missing for ${newest}`);
    return [m, r.change];
  })) as Record<Measure, number>;
  return { through: newest.slice(0, 4) + (newest.endsWith('1') ? '-06-30' : '-12-31'), changes };
}

export type Compared = { what: string; old: number | null; now: number | null; far: boolean };
/** Old and new side by side. `far` marks a move over 25%, or a line that disappeared: most likely a typing mistake. */
export function compare(kind: 'india', old: India | null, now: India): Compared[];
export function compare(kind: 'abuDhabi', old: AbuDhabi | null, now: AbuDhabi): Compared[];
export function compare(kind: 'india' | 'abuDhabi', old: India | AbuDhabi | null, now: India | AbuDhabi): Compared[] {
  const flat = (x: India | AbuDhabi | null) => new Map<string, number>(!x ? [] : 'cities' in x ? x.cities.map(c => [c.n, c.p]) : Object.entries(x.changes));
  const a = flat(old), b = flat(now);
  return [...new Set([...a.keys(), ...b.keys()])].map(what => {
    const was = a.get(what) ?? null, is = b.get(what) ?? null;
    const far = was !== null && (is === null || (kind === 'india' ? Math.abs(is / was - 1) > 0.25 : Math.abs(is - was) > 25));
    return { what, old: was, now: is, far };
  });
}

/** The last day figures may carry before newer ones are late. Dubai counts 21 days from the end of the month after. */
export function overdue(kind: 'dubai' | 'india' | 'abuDhabi', latest: string, today: string): boolean {
  const [months, days] = { dubai: [1, 21], india: [5, 0], abuDhabi: [8, 0] }[kind];
  const due = new Date(Date.UTC(Number(latest.slice(0, 4)), Number(latest.slice(5, 7)) + months, days));
  return today > due.toISOString().slice(0, 10);
}
