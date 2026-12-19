import type { Db } from '../src/db.ts';
import { beforeEach, describe, expect, test } from 'vitest';
import * as dubai from '../src/property/dubai.ts';
import { compare, overdue, parseAbuDhabi, parseIndia } from '../src/property/manual.ts';
import { dailyJob } from '../src/jobs.ts';
import type { Deps } from '../src/prices.ts';
import { blob, checks } from '../src/store.ts';
import { counted, emptyDb } from './db.ts';
import { text } from './fixtures.ts';
import { fakeYahoo, type Fake } from './yahoo-fake.ts';
import mockup from '../design/mockup/data.js?raw';
import indiaCsv from '../data/india.csv?raw';
import abuDhabiCsv from '../data/abu-dhabi.csv?raw';

const { buildDubai, importDubai } = dubai;
const approved = JSON.parse(mockup.slice(mockup.indexOf('{'), mockup.lastIndexOf('}') + 1));
const csv = (name: string) => text(`dubai/${name}.csv`);
const files = async () => ({
  communities: await csv('communities'), bedrooms: await csv('community_bedrooms'), monthly: await csv('community_monthly'),
  marketMonthly: await csv('market_monthly'), marketBedrooms: await csv('market_bedrooms'), marketYearly: await csv('market_yearly'),
});
/** The mockup rounded exact halves to the even number (693584.5 to 693584), so its last digit may be one lower. */
function same(a: any, b: any, path = ''): void {
  if (typeof a === 'number' && typeof b === 'number') return expect(Math.abs(a - b), `${path}: ${a} and ${b}`).toBeLessThanOrEqual(Number.isInteger(a) && Number.isInteger(b) ? 1 : 0.1001);
  if (a === null || typeof a !== 'object') return expect(a, path).toBe(b);
  expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
  for (const k of Object.keys(a)) same(a[k], b[k], `${path}.${k}`);
}
const TODAY = '2026-12-17';

describe('Dubai homes', () => {
  test('come out as they were in the approved design', async () => {
    const d = buildDubai(await files(), TODAY);
    expect(d.through).toBe('2026-11');
    expect(d.yearChange).toBeCloseTo(3.246, 3); // 12 months against the 12 before, from unrounded figures
    expect(d.average12).toBe(1719);
    expect(d.sales['2025']).toBe(215386); // the official total is 214,912
    expect(d.areas.length).toBe(86);
    expect(d.areas.find(a => a.n === 'Dubai World Central')).toMatchObject({ p: 1699, k: 12216 });
    expect(d.areas.map(a => a.n)).toEqual(approved.dubai.map((a: any) => a.n));
    same(d.areas, approved.dubai);
    same(d.beds, approved.beds);
    same(d.city, approved.city);
  });
  test('the month still in progress is left out', async () => {
    const f = await files();
    f.marketMonthly += 'Dubai,2026-12,Dec 2026,900,2400,1300,2100,1200000,1000\n';
    f.monthly += 'Dubai World Central,dubai-world-central,2026-12,Dec 2026,9,2500,1,1,1,9\n';
    const d = buildDubai(f, TODAY);
    expect([d.through, d.average12, d.city.at(-1)![0], d.areas[0].h.at(-1)![0]]).toEqual(['2026-11', 1719, '2026-11', '2026-11']);
    expect(buildDubai(f, '2027-01-01').through).toBe('2026-12');
  });
  test('a missing month does not stretch the year', async () => {
    const f = await files();
    f.marketMonthly = f.marketMonthly.replace(/Dubai,2026-05,[^\n]*\n/, '');
    expect(() => buildDubai(f, TODAY)).toThrow('May 2026 is missing');
  });
  test('a name with a comma in quotes is read whole', async () => {
    const f = await files();
    f.communities = f.communities.replace('Dubai World Central,dubai', '"Dubai World, Central",dubai');
    expect(buildDubai(f, TODAY).areas[0]).toMatchObject({ n: 'Dubai World, Central', p: 1699, k: 12216 });
  });
  test('a file with a missing column is refused', async () => {
    const f = await files();
    f.communities = f.communities.replace('psf_median', 'psf');
    expect(() => buildDubai(f, TODAY)).toThrow('communities has no column called psf_median');
  });
  test('a file cut short is refused', async () => {
    const f = await files();
    f.communities = f.communities.slice(0, 3000);
    expect(() => buildDubai(f, TODAY)).toThrow('areas');
  });
  test('a 2025 total 3.1% from the official one is refused', async () => {
    const f = await files();
    f.marketYearly = f.marketYearly.replace('215386', '221574');
    expect(() => buildDubai(f, TODAY)).toThrow('2025 has 221,574 sales here and 214,912 in the official total');
  });
  test('nothing offered to other code compares two single months', () => {
    expect(Object.keys(dubai).sort()).toEqual(['DATA_DUBAI', 'buildDubai', 'importDubai']);
  });
});

describe('fetching the Dubai file', () => {
  let db: Db, y: Fake, d: Deps;
  beforeEach(async () => {
    db = await emptyDb();
    y = fakeYahoo();
    d = { db, fetch: y.fetch, now: () => Date.parse('2026-12-17T04:00Z') };
  });
  const saved = async () => JSON.parse((await blob(db, 'property:dubai')) ?? 'null');

  test('the first time it is saved, after that only a changed file is', async () => {
    expect(await importDubai(d)).toBe('saved');
    expect((await saved()).average12).toBe(1719);
    y.urls.length = 0;
    expect(await importDubai(d)).toBe('unchanged');
    expect(y.urls.length).toBe(6); // all six answer 304
  });
  test('when one file changes, all six are read again', async () => {
    await importDubai(d);
    y.edit(/market_yearly/, b => b.replace('146116', '150000'));
    expect(await importDubai(d)).toBe('saved');
    expect((await saved()).sales['2026']).toBe(150000);
  });
  test('a refused file leaves the old figures, and is tried again next time', async () => {
    await importDubai(d);
    y.edit(/market_yearly/, b => b.replace('215386', '221574'));
    expect(await importDubai(d)).toBe('refused');
    expect((await saved()).sales['2025']).toBe(215386);
    expect((await checks(db, 1))[0]).toMatchObject({ source: 'Data Dubai', ok: false, detail: expect.stringContaining('221,574') });
    expect(await importDubai(d)).toBe('refused');
    y.reset();
    expect(await importDubai(d)).toBe('unchanged'); // the file we already had is back
  });
  test('figures older than the saved ones are refused', async () => {
    await importDubai(d);
    y.edit(/market_monthly/, b => b.replace(/Dubai,2026-11,[^\n]*\n?/, ''));
    expect(await importDubai(d)).toBe('refused');
    expect((await saved()).through).toBe('2026-11');
  });
  test('the daily check includes it, last, so a fault there stops nothing else', async () => {
    await dailyJob(d);
    expect((await saved()).through).toBe('2026-11');
    expect(y.urls.findIndex(u => u.includes('github'))).toBeGreaterThan(y.urls.findIndex(u => u.includes('yahoo')));
    y.edit(/github/, 503);
    await dailyJob(d);
    expect((await checks(db, 1))[0]).toMatchObject({ source: 'Data Dubai', ok: false, detail: 'Data Dubai is not responding (503)' });
    expect((await saved()).through).toBe('2026-11');
  });
  test('the daily check stays inside the free limits', async () => {
    await importDubai(d);
    y.urls.length = 0;
    y.edit(/market_yearly/, b => b.replace('146116', '150000'));
    const c = counted(db);
    await dailyJob({ ...d, db: c.db });
    expect(y.urls.length).toBeLessThanOrEqual(50);
    expect(c.calls()).toBeLessThanOrEqual(50);
  });
});

describe('India, loaded by hand', () => {
  const head = 'city,quarter_end,price_sqft,year_change,valuations\n';
  test('the file in the project gives the approved figures', () => {
    const i = parseIndia(indiaCsv);
    expect(i.through).toBe('2026-09-30');
    expect(i.cities).toEqual(approved.india);
  });
  test('the order of the rows does not matter', () => {
    const [first, ...rest] = indiaCsv.trim().split('\n');
    expect(parseIndia([first, ...rest.reverse()].join('\n')).cities).toEqual(approved.india);
  });
  test.each([
    ['Mumbai,2026-09-30,30030,12.5', 'Line 2 has 4 values, not 5'],
    ['Mumbai,2026-09-31,30030,12.5,10', 'Line 2: 2026-09-31 is not the last day of a quarter'],
    ['Mumbai,2026-08-31,30030,12.5,10', 'Line 2: 2026-08-31 is not the last day of a quarter'],
    ['Mumbai,2026-09-30,30O30,12.5,10', 'Line 2: price_sqft "30O30" is not a number'],
    ['Mumbai,2026-09-30,30030,,10', 'Mumbai has no year_change for its newest quarter'],
    ['Mumbai,2026-09-30,30030,12.5,10\nMumbai,2026-09-30,1,1,1', 'Line 3: Mumbai has 2026-09-30 twice'],
    ['Mumbai,2026-09-30,30030,12.5,10\nPune,2026-06-30,1,1,1', 'Pune stops at 2026-06-30'],
    ['Mumbai,2025-09-30,26697,,\nMumbai,2026-09-30,30030,21.5,10', 'Mumbai: 21.5% does not fit its own prices, which give 12.5%'],
    ['', 'There are no figures in the file'],
  ])('%j is refused', (rows, message) => {
    expect(() => parseIndia(head + rows)).toThrow(message);
  });
  test('a missing column is refused', () => {
    expect(() => parseIndia('city,price\nMumbai,1')).toThrow('The first line must be city,quarter_end,price_sqft,year_change,valuations');
  });
});

describe('Abu Dhabi, loaded by hand', () => {
  const head = 'measure,period,year_change\n';
  test('the file in the project gives the approved figures', () => {
    expect(parseAbuDhabi(abuDhabiCsv)).toEqual({ through: '2026-06-30', changes: { flatPrices: 20, villaPrices: 12, flatRents: 17, villaRents: 9 } });
  });
  test('only the newest period counts, and all four measures must be there', () => {
    const all = (p: string, n: number) => ['flatPrices', 'villaPrices', 'flatRents', 'villaRents'].map(m => `${m},${p},${n}`).join('\n');
    expect(parseAbuDhabi(head + all('2026-H1', 1) + '\n' + all('2026-H2', 2))).toEqual({ through: '2026-12-31', changes: { flatPrices: 2, villaPrices: 2, flatRents: 2, villaRents: 2 } });
    expect(() => parseAbuDhabi(head + 'flatPrices,2026-H1,20')).toThrow('villaPrices is missing for 2026-H1');
    expect(() => parseAbuDhabi(head + all('2026-H3', 1))).toThrow('Line 2: 2026-H3 is not a half-year');
    expect(() => parseAbuDhabi(head + 'boats,2026-H1,20')).toThrow('Line 2: there is no measure called boats');
  });
});

describe('checking a new hand-loaded file against the last one', () => {
  test('India: old and new side by side, and a move over 25% is marked', () => {
    const old = parseIndia(indiaCsv), now = structuredClone(old);
    now.cities[0].p = 40000;
    now.cities[1].p = 20000;
    const c = compare('india', old, now);
    expect(c[0]).toEqual({ what: 'Mumbai', old: 30030, now: 40000, far: true }); // up 33%
    expect(c[1]).toEqual({ what: 'Gurugram', old: 19317, now: 20000, far: false });
    now.cities.pop();
    expect(compare('india', old, now).at(-1)).toEqual({ what: 'Ahmedabad', old: 8625, now: null, far: true });
  });
  test('Abu Dhabi: a change that itself moves by more than 25 points is marked', () => {
    const old = parseAbuDhabi(abuDhabiCsv), now = structuredClone(old);
    now.changes.flatPrices = 46;
    expect(compare('abuDhabi', old, now).map(r => r.far)).toEqual([true, false, false, false]);
  });
  test('with nothing saved yet, nothing is marked', () => {
    expect(compare('india', null, parseIndia(indiaCsv)).every(r => !r.far && r.old === null)).toBe(true);
  });
});

test.each([
  ['dubai', '2026-11', '2027-01-21', false], ['dubai', '2026-11', '2027-01-22', true], // December is due 21 days after it ends
  ['india', '2026-09-30', '2027-02-28', false], ['india', '2026-09-30', '2027-03-01', true],
  ['abuDhabi', '2026-06-30', '2027-02-28', false], ['abuDhabi', '2026-06-30', '2027-03-01', true],
] as const)('%s through %s on %s: overdue is %s', (kind, latest, today, is) => expect(overdue(kind, latest, today)).toBe(is));
