# Soumil Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the approved mockup into a private, live dashboard of five stock markets and three property markets that costs nothing a month and never shows a wrong number without warning.

**Architecture:** One Cloudflare Worker serves the pages, a small JSON API and five timed jobs. Jobs read Yahoo Finance, check every reading against fixed rules, and save closes in a D1 database. The browser talks only to our Worker, and the front end is the approved mockup moved into typed modules.

**Tech Stack:** TypeScript, Cloudflare Workers + D1, wrangler 4, vitest 4.1 with `@cloudflare/vitest-pool-workers`, esbuild, `jose` (login check), Fontsource fonts. No front-end framework.

**Spec:** `docs/2026-12-17-soumil-tracker-design.md`. Approved screens: `design/mockup/`.

## Global Constraints

- No monthly cost. Stay inside Cloudflare's free plan: 10 ms of processor time per run, 50 outside requests per run, 50 database calls per run (a `batch()` counts as one), 5 timed jobs, 500 MB per database.
- The browser never contacts Yahoo, Google Fonts or any other outside site.
- Never estimate. No filled gaps, no averages for missing days.
- Every number on screen can show its source and its date.
- At most 40 followed shares per market. Yahoo takes at most 20 symbols per request.
- Times on screen are Doha time, 24-hour. Stored times are UTC milliseconds; stored dates are the exchange's own local date, `YYYY-MM-DD`.
- Spelling is exactly "Soumil"; the wordmark is "soumil".
- Copy: plain words, no em dashes, no AI-written sentences at runtime.
- Works from 320 px wide, with the keyboard alone, and with reduced motion. Light theme only.
- Node 22.19 or newer. `vitest` stays on 4.1.x because the Workers test pool does not support 5.
- Commit after each task, locally. Never `git push` or deploy without Shawn's yes in that conversation.
- Dev server runs on port 4321.
- Files in `test/fixtures/2026-12-17/` are real saved responses. Never edit them.

## Review Focus

1. **Opening the app at a time the mockup never showed** (09:00, midnight, Saturday). Expect a sentence that is true at that moment, not "closed" while a market trades. Pinned in Task 9.
2. **Dubai on a Friday.** Yahoo has no Friday prices. Expect Thursday's price with its date, and on Monday a change labelled "since Thursday". Pinned in Tasks 4 and 10.
3. **Yahoo answers normally but leaves out a share, or sends an empty list.** Expect that share to keep its last good price and the others to update. Pinned in Task 3.
4. **Phone and laptop open together, or a job that runs twice.** Expect one request to Yahoo and one saved close. Pinned in Tasks 5 and 7.
5. **A starred or compared share that is no longer followed, or no stars at all.** Expect the page to work and explain the empty space. Pinned in Task 10.

## Found while planning

These came from testing the real services on 17 December. The design doc has been corrected to match.

| Finding | What the plan does |
|---|---|
| Yahoo copies the previous price into some days. Some are holidays, but 13 December in Qatar and 10 November in Dubai were real sessions | `cleanBars` drops them (Task 4). Our own saved closes fill future days |
| Yahoo's dollar rate for the riyal swung between 3.50 and 3.65 in a month, though the official rate is fixed at 3.64 | Use the official fixed rates for the riyal and the dirham. Only the rupee comes from Yahoo (Task 6) |
| Yahoo's `currentTradingPeriod` was a day old for Qatar | Opening hours come only from our calendar (Task 2) |
| Yahoo's many-share request has no volume and no opening price | Past prices use one request per share. The "Open" row for a share is called "First price" |
| Cloudflare hides the login identity from apps that serve their own pages | The Worker checks the signed login token itself (Task 7) |
| Cloudflare's free login setup asks for payment details, without charging | A person does this step. If that is refused, stop and ask Shawn (Task 1) |

## File map

```
wrangler.jsonc  package.json  tsconfig.json  vitest.config.ts
migrations/0001_start.sql
src/index.ts            routes requests and timed jobs, nothing else
src/types.ts            shared types
src/list.ts             the 65 starting shares and 8 indexes
src/calendar.ts         opening hours and next opening
src/holidays.ts         dates per exchange, with the page they came from
src/feeds/yahoo.ts      read Yahoo
src/feeds/fred.ts       read the S&P 500 check
src/rules.ts            every accuracy rule, pure functions
src/store.ts            every database call
src/jobs.ts             close, daily and first-load jobs
src/live.ts             refresh while the page is open
src/api.ts  src/auth.ts
src/property/dubai.ts  src/property/manual.ts
web/index.html  web/style.css  web/_headers  web/main.ts
web/view.ts             API data into the shape the screens use
web/sentence.ts         the sentence at the top
web/lib/{format,spring,chart,pieces}.ts   from mockup ui.js
web/views/{today,markets,shares,property,sources}.ts  web/sheet.ts  web/search.ts
scripts/{build,seed,first-load,import-property,check-week}.mjs
test/*.test.ts  test/browser/run.mjs
```

---

### Task 1: Project skeleton and proof test

**Files:** Create `package.json`, `tsconfig.json`, `vitest.config.ts`, `wrangler.jsonc`, `.gitignore`, `src/index.ts`, `src/proof.ts`, `test/proof.test.ts`

**Interfaces:**
- Produces: `proof(fetcher: typeof fetch): Promise<ProofRow[]>` with `ProofRow = { name: string; status: number; bytes: number; ms: number; newest: string | null }`. Deleted in Task 11.

- [ ] **Step 1:** `git init` in the project root. `.gitignore`: `node_modules`, `dist`, `.wrangler`, `.dev.vars`. Commit the existing `docs`, `design` and `test/fixtures` first.
- [ ] **Step 2:** Install `wrangler@4 typescript esbuild vitest@~4.1 @cloudflare/vitest-pool-workers jose @fontsource-variable/literata @fontsource-variable/schibsted-grotesk`. Scripts: `dev` = `wrangler dev --port 4321`, `test` = `vitest run`, `check` = `tsc --noEmit`.
- [ ] **Step 3:** `wrangler.jsonc`: name `soumil`, `"preview_urls": false`, D1 binding `DB`, observability on, and these UTC schedules. Use day names, because Cloudflare counts Sunday as 1.

| Job | Schedule | Doha time |
|---|---|---|
| India close | `20 10,12 * * MON-FRI` | 13:20 and 15:20 |
| Qatar close | `40 10,12 * * SUN-THU` | 13:40 and 15:40 |
| UAE close | `20 11,13 * * MON-FRI` | 14:20 and 16:20 |
| USA close | `30 21,23 * * MON-FRI` | 00:30 and 02:30 |
| Daily check | `0 4,6 * * *` | 07:00 and 09:00 |

- [ ] **Step 4: Failing test.** With a fake fetcher that serves the fixtures:

```ts
const rows = await proof(fake);
expect(rows.map(r => r.name)).toEqual(['Qatar shares', 'Qatar index', 'Dubai shares', 'S&P check', 'Dubai homes']);
expect(rows.every(r => r.status === 200 && r.bytes > 1000)).toBe(true);
expect(rows[0].newest).toBe('2026-12-17');
```

- [ ] **Step 5:** Implement `proof`. Same addresses as `test/fixtures/2026-12-17/README.md`; "Dubai homes" is `community_monthly.csv` (475 KB, the largest file) and must be fully parsed, so its processor time is measured. Serve it at `/proof` and run it on every schedule, writing rows with `console.log(JSON.stringify(rows))`.
- [ ] **Step 6:** `npm test` passes. Commit.
- [ ] **Step 7: A person does this.** Shawn or Soumil creates the Cloudflare account, runs `npx wrangler login`, turns on Zero Trust Free (asks for payment details, does not charge), and protects the Worker with Access for their two email addresses.
- [ ] **Step 8:** With Shawn's yes, `npx wrangler deploy`. Pass only if all five are true:
  1. Every row is 200 from Cloudflare on three runs, hours apart.
  2. Processor time in Workers Logs stays under 7 ms per run.
  3. A private browser window gets the login page for `/`, `/proof` and any other path.
  4. A run on a Friday after 14:00 Doha records whether Dubai's `newest` is that Friday.
  5. A run on a Sunday after 13:30 Doha shows Qatar's `newest` is that Sunday.

**Stop rule:** if 1, 2 or 3 fails, stop and bring Shawn the options. If only 4 fails, continue; Task 4 covers it. Tasks 2 to 5, 8 and 9 do not depend on the host and may go ahead while the account is being made.

---

### Task 2: Trading calendar

**Files:** Create `src/types.ts`, `src/calendar.ts`, `src/holidays.ts`, `test/calendar.test.ts`

**Interfaces:**
- Produces:

```ts
type Market = 'Qatar' | 'Dubai' | 'Abu Dhabi' | 'India' | 'USA';
type Session = { date: string; open: number; close: number };
sessionOn(m: Market, date: string): Session | null
previousSession(m: Market, date: string): Session
phase(m: Market, now: number): 'before' | 'open' | 'after' | 'holiday' | 'weekend'
nextChange(m: Market, now: number): { kind: 'opens' | 'closes'; at: number; unless: string | null }
localDate(m: Market, at: number): string
HOLIDAYS: Record<Market, { source: string; checked: string; closed: Record<string, string>;
  unsure: Record<string, string>; hours: Record<string, [string, string]> }>
```

- [ ] **Step 1: Failing tests.**

```ts
const z = (s: string) => Date.parse(s);
expect(sessionOn('Qatar', '2026-12-17')).toEqual({ date: '2026-12-17', open: z('2026-12-17T06:30Z'), close: z('2026-12-17T10:15Z') });
expect(sessionOn('India', '2026-12-17')).toMatchObject({ open: z('2026-12-17T03:45Z'), close: z('2026-12-17T10:00Z') });
expect(sessionOn('Dubai', '2026-12-18')).toMatchObject({ open: z('2026-12-18T06:00Z'), close: z('2026-12-18T11:00Z') });
expect(sessionOn('Qatar', '2026-12-18')).toBeNull();                       // Friday
expect(sessionOn('USA', '2026-12-17')!.close).toBe(z('2026-12-17T21:00Z')); // winter: midnight in Doha
expect(sessionOn('USA', '2026-07-15')!.close).toBe(z('2026-07-15T20:00Z')); // summer: 23:00 in Doha
expect(sessionOn('USA', '2026-12-24')!.close).toBe(z('2026-12-24T18:00Z')); // short day
expect(sessionOn('USA', '2026-12-25')).toBeNull();
expect(phase('USA', z('2026-12-25T16:00Z'))).toBe('holiday');
expect(previousSession('Qatar', '2026-12-20').date).toBe('2026-12-17');
expect(nextChange('Qatar', z('2026-12-17T16:18Z'))).toEqual({ kind: 'opens', at: z('2026-12-20T06:30Z'), unless: 'National Day' });
```

- [ ] **Step 2:** Implement with `Intl.DateTimeFormat` time zones (`Asia/Qatar`, `Asia/Dubai`, `Asia/Kolkata`, `America/New_York`), so clock changes need no table. `hours` overrides one date, for short days and Ramadan.
- [ ] **Step 3:** Fill `HOLIDAYS` for 17 December 2026 to 31 December 2027 from each exchange's own published calendar, with the page address and the date checked. A date the exchange has not confirmed goes in `unsure` with its name, never in `closed`. Islamic holidays and Ramadan hours stay `unsure` until each exchange announces them.
- [ ] **Step 4:** Add a test that fails when today is past 1 December and next year has no dates. `npm test` passes. Commit.

---

### Task 3: Read the price feed

**Files:** Create `src/feeds/yahoo.ts`, `src/feeds/fred.ts`, `test/yahoo.test.ts`

**Interfaces:**
- Consumes: `Market`, `localDate`.
- Produces:

```ts
type RawBar = { date: string; close: number | null; volume: number | null };
type Reading = { symbol: string; currency: string; price: number; asOf: number; date: string;
  volume: number | null; first: number | null; high: number | null; low: number | null; points: [number, number][] };
parseSpark(body: unknown, zone: string): Map<string, Reading>
parseDaily(body: unknown, zone: string): Map<string, RawBar[]>      // many shares, no volume
parseChart(body: unknown): { reading: Reading; bars: RawBar[]; splits: { date: string; ratio: number }[] }
fetchShares(symbols: string[], f: typeof fetch): Promise<Map<string, Reading>>   // groups of 20
fetchDaily(symbols: string[], f: typeof fetch): Promise<Map<string, RawBar[]>>   // last 5 days
fetchChart(symbol: string, range: '1d' | '1y', f: typeof fetch): Promise<ReturnType<typeof parseChart>>
lastFred(csv: string): { date: string; close: number }
class FeedDown extends Error { constructor(public source: string, public status: number) }
```

- [ ] **Step 1: Failing tests, all from fixtures.**

```ts
const q = parseSpark(spark('qatar'), 'Asia/Qatar');
expect(q.size).toBe(18);
expect(q.get('QNBK.QA')).toMatchObject({ currency: 'QAR', price: 18.3, date: '2026-12-17', volume: 5431646, high: 18.72, low: 18.3 });
const c = parseChart(chart('QNBK.QA-1y-1d'));
expect(c.bars.length).toBe(249);
expect(c.bars.find(b => b.date === '2026-12-13')).toMatchObject({ volume: 0 });
expect(parseDaily(spark('qatar-1mo-1d'), 'Asia/Qatar').get('QNBK.QA')!.at(-2)).toMatchObject({ date: '2026-12-16', close: expect.closeTo(18.68, 3) });
expect(parseChart(chart('NFLX-2y-1d-split')).splits[0].ratio).toBe(10);
expect(parseChart(chart('nifty-1d-5m')).reading.first).toBeCloseTo(25596.2, 1);
expect(lastFred(csv)).toEqual({ date: '2026-12-16', close: 6974.08 });
```

Plus, by editing a copy in memory: `a share missing from the answer is missing from the map and the rest stay`, `an empty result throws FeedDown`, `a share with no prices today gives no Reading`, `45 symbols make 3 requests`, `status 429 throws FeedDown with 429`.

- [ ] **Step 2:** Implement. Never read `chartPreviousClose`, `previousClose`, `regularMarketChangePercent`, `fulldayChange` or `currentTradingPeriod`; a test greps the file for those names and fails if one appears. Requests time out after 6 seconds.
- [ ] **Step 3:** `npm test` passes. Commit.

---

### Task 4: Accuracy rules

**Files:** Create `src/rules.ts`, `test/rules.test.ts`

**Interfaces:**
- Consumes: `RawBar`, `Reading`, `Session`, `previousSession`.
- Produces:

```ts
type Close = { date: string; close: number; volume: number | null };
type State = 'ok' | 'checking' | 'late' | 'wrong';
cleanBars(bars: RawBar[]): Close[]
change(price: number, saved: Close[], m: Market, session: string): { pct: number | null; since: string | null }
judge(r: Reading, x: { symbol: string; currency: string; market: Market; session: string; kind: 'share' | 'index';
  previous: number | null; held: { price: number; at: number } | null }): { state: State; reason: string }
agrees(a: number, b: number): boolean          // within 0.1%
feedMatches(feed: RawBar[], saved: Close[], session: string): 'match' | 'differs' | 'no evidence'
LIMIT: Record<Market, number>                  // Qatar, Dubai, Abu Dhabi 16; India 21; USA 30
```

- [ ] **Step 1: Failing tests.**

```ts
const kept = cleanBars(qnb.bars);
expect(kept.length).toBe(244);
expect(kept.some(b => b.date === '2026-12-13')).toBe(false);
expect(cleanBars([bar('2026-01-05', 10, 500), bar('2026-01-06', 10, 700)]).length).toBe(2); // unchanged but traded: keep
expect(change(18.3, kept, 'Qatar', '2026-12-17')).toEqual({ pct: expect.closeTo(-2.03, 2), since: null });
expect(change(14.4, [close('2026-12-17', 14.2)], 'Dubai', '2026-12-21').since).toBe('2026-12-17'); // Friday missing
expect(change(5, [], 'Dubai', '2026-12-21')).toEqual({ pct: null, since: null });
```

`judge`, one test each, with QNB's real reading changed as named:

| Case | State |
|---|---|
| Unchanged | `ok` |
| Symbol or currency differs | `wrong` |
| Its date is before the session | `late` |
| Right date, volume 0, a share | `late` |
| Right date, no volume, an index | `ok` |
| 16.1% from the previous close, nothing held | `checking` |
| 15.9% from the previous close | `ok` |
| 16.1%, and a held price within 2% from 5 or more minutes earlier | `ok` |
| 16.1%, and a held price from 1 minute earlier | `checking` |
| No previous close at all | `ok` |

`feedMatches` compares Yahoo's last close before the session with ours for the same date: 18.68 against 18.68 is `match`; 18.68 against 18.72 is `differs`; a Yahoo day whose price equals the day before it, such as 13 December, is `no evidence`; a date we never saved is `no evidence`.

- [ ] **Step 2:** Implement. `cleanBars` drops a bar when its close is null, or when its volume is 0 and its close equals the bar before it. `change` uses the newest saved close before `session`; `since` is set when that is not `previousSession`.
- [ ] **Step 3:** `npm test` passes. Commit.

---

### Task 5: Storage

**Files:** Create `migrations/0001_start.sql`, `src/store.ts`, `src/list.ts`, `test/store.test.ts`

**Interfaces:**
- Produces, all taking `db: D1Database` first:

```ts
followed(db, m?: Market): Promise<Instrument[]>
follow(db, i: Instrument): Promise<'added' | 'already' | 'full'>      // full at 40 in a market
unfollow(db, symbol: string): Promise<void>                           // keeps its closes
saveCloses(db, rows: (Close & { symbol: string; source: string })[]): Promise<number>
saveQuotes(db, rows: QuoteRow[]): Promise<void>
quotes(db): Promise<QuoteRow[]>
closesBefore(db, symbols: string[], date: string, n: number): Promise<Map<string, Close[]>>
setStars(db, symbols: string[]): Promise<void>   stars(db): Promise<string[]>
log(db, job: string, source: string, ok: boolean, detail: string): Promise<void>
claim(db, key: string, everyMs: number, now: number): Promise<boolean>
rebuild(db, m: Market): Promise<void>            // writes blobs['history:' + m]
putBlob(db, key: string, json: string): Promise<void>   blob(db, key: string): Promise<string | null>
type Instrument = { symbol: string; code: string; name: string; fullName: string; market: Market; currency: string; kind: 'share' | 'index'; position: number };
type QuoteRow = { symbol: string; session: string; price: number; first: number | null; high: number | null; low: number | null; volume: number | null;
  points: [number, number][]; asOf: number; fetchedAt: number; state: State; reason: string; held: { price: number; at: number } | null };
```

- [ ] **Step 1:** Tables: `shares`, `closes` (primary key `symbol, date`), `quotes`, `rates` (primary key `currency, date`), `stars`, `checks`, `blobs`. Seed `src/list.ts` from `design/mockup/data.js`: 18 Qatar, 16 Dubai, 16 India, 15 USA, plus the 8 indexes `^NSEI ^BSESN ^GNRI.QA DFMGI.AE FADGI.FGI ^GSPC ^IXIC ^DJI`.
- [ ] **Step 2: Failing tests:** `saving the same close twice leaves one row`; `a later close for the same day replaces the first and is logged`; `claim gives true to only one of two calls at the same moment`; `the 41st share in a market is refused`; `unfollowing keeps the closes`; `saving 65 closes uses one database call` (count calls through a wrapper); `rebuild writes [date, close] pairs in date order`.
- [ ] **Step 3:** Implement. Writes go through one statement reading `json_each(?)`. `rebuild` builds its text inside SQL with `json_group_array`, so the Worker never parses thousands of rows. `claim` is one `UPDATE ... WHERE at <= ?` whose change count decides.
- [ ] **Step 4:** `npm test` passes. Commit.

---

### Task 6: Timed jobs

**Files:** Create `src/jobs.ts`, `test/jobs.test.ts`. Modify `src/index.ts`

**Interfaces:**
- Produces:

```ts
type Deps = { db: D1Database; fetch: typeof fetch; now: () => number };
closeJob(d: Deps, markets: Market[]): Promise<void>
dailyJob(d: Deps): Promise<void>
loadHistory(d: Deps, symbol: string): Promise<number>   // one share, one year
JOBS: Record<string, (d: Deps) => Promise<void>>  // keys are the five schedules in wrangler.jsonc
```

- [ ] **Step 1: Failing tests:** `Qatar close on 17 December saves 18 shares and the index`; `running it twice leaves the same rows`; `on a holiday it makes no request`; `a held price is not saved as a close, and is saved when the second run agrees`; `one share missing still saves the other 17 and logs the missing one`; `Yahoo down leaves quotes unchanged and logs "Yahoo Finance is not responding"`; `a split reloads that share's full history and its price is not held`; `when Yahoo's last close differs from ours the price is held with the reason "Yahoo changed its last close"`; `each job stays at or under 50 requests and 50 database calls with 40 shares`; `every schedule in wrangler.jsonc has a job`.
- [ ] **Step 2:** Implement `closeJob`: stop if there was no session today; fetch today's shares, the last 5 days, and the index charts; `judge` and `feedMatches` each; save `ok` ones; `rebuild` the market; log one row per source.
- [ ] **Step 3: Failing tests for `dailyJob`:**

```ts
expect(await rate('USD')).toBe(3.64);                    // fixed by Qatar Central Bank
expect(await rate('AED')).toBeCloseTo(0.99115, 5);       // 3.64 / 3.6725, both fixed
expect(await rate('INR')).toBeCloseTo(0.039444, 6);      // 3.64 / 92.283
```

Plus `a rupee rate more than 5% from yesterday is held`; `FRED within 0.1% logs a pass`; `FRED 0.2% away logs a mismatch and marks the S&P close "checking" with the reason "Two sources disagree"`; `a day FRED has not published yet is not a failure`.

- [ ] **Step 4:** Implement `dailyJob`: rupee rate, FRED, then the Dubai homes import from Task 8 once it exists.
- [ ] **Step 5:** `npm test` passes. Commit.

---

### Task 7: Login and API

**Files:** Create `src/auth.ts`, `src/api.ts`, `src/live.ts`, `test/api.test.ts`. Modify `src/index.ts`

**Interfaces:**
- Produces:

```ts
requireUser(req: Request, env: Env, keys?: JWTVerifyGetKey): Promise<string | null>   // email
refresh(d: Deps): Promise<void>
type Base = { shares: Instrument[]; history: Record<string, [string, number][]>; rates: Rates; property: Property };
type Live = { now: number; quotes: Record<string, QuoteRow & { pct: number | null; since: string | null }>;
  phases: Record<Market, ReturnType<typeof phase>>; next: Record<Market, ReturnType<typeof nextChange>>;
  stars: string[]; sources: SourceRow[] };
type Rates = { AED: number; INR: number; USD: number; date: string };
type SourceRow = { what: string; source: string; check: string; latest: string | null; state: 'ok' | 'late' | 'waiting' | 'down'; note: string };
```

| Route | Does |
|---|---|
| `GET /api/base` | `Base`, joined from saved text without parsing, with an `ETag` |
| `GET /api/live` | Calls `refresh`, then returns `Live` |
| `GET /api/find?q=` | Yahoo search, only `.QA`, `.AE`, `.NS` and US shares not followed yet, at most 6 |
| `POST /api/shares`, `DELETE /api/shares/:symbol` | Follow with one year of history, or stop following |
| `PUT /api/stars` | Saves the starred list |

- [ ] **Step 1: Failing login tests,** signing tokens with a test key: `no token is 403`; `wrong audience is 403`; `expired is 403`; `an email outside ALLOWED is 403`; `missing TEAM or AUD settings is 403`; `LOCAL=1 works only on localhost`; `a change sent from another site is 403`.
- [ ] **Step 2:** Implement with `jose`: read `Cf-Access-Jwt-Assertion`, check signature, issuer, audience, expiry and email. Anything unexpected means 403.
- [ ] **Step 3: Failing API tests:** `two live calls at once make one set of Yahoo requests`; `a second call 4 minutes later makes none, 5 minutes later makes one`; `a closed market is not requested once its close is saved`; `when Yahoo takes over 6 seconds the saved prices come back and are marked late`; `an unchanged base answers 304`; `following an unknown share is refused`; `sources lists 10 rows`.
- [ ] **Step 4:** Implement. `refresh` uses `claim(db, 'refresh:' + market, 300000, now)` for each open market. All answers carry `Cache-Control: private, no-store` except `/api/base`, which is `private, no-cache`.
- [ ] **Step 5:** `npm test` passes. Commit.

---

### Task 8: Property

**Files:** Create `src/property/dubai.ts`, `src/property/manual.ts`, `scripts/import-property.mjs`, `data/india.csv`, `data/abu-dhabi.csv`, `test/property.test.ts`. Modify `src/jobs.ts`

**Interfaces:**
- Produces:

```ts
type Property = { dubai: Dubai; india: India; abuDhabi: AbuDhabi };
buildDubai(f: { communities: string; bedrooms: string; monthly: string; marketMonthly: string; marketBedrooms: string; marketYearly: string }): Dubai
type Dubai = { through: string; yearChange: number; average12: number; areas: Area[]; city: [string, number, number, number, number][]; beds: Bed[]; sales: Record<string, number> };
importDubai(d: Deps): Promise<'unchanged' | 'saved' | 'refused'>
parseIndia(csv: string): India          // city,quarter_end,price_sqft,year_change,valuations
parseAbuDhabi(csv: string): AbuDhabi    // measure,period,year_change
overdue(kind: 'dubai' | 'india' | 'abuDhabi', latest: string, today: string): boolean  // 21 days, 5 months, 8 months after the period ends
```

- [ ] **Step 1: Failing tests.**

```ts
const d = buildDubai(fixtures);
expect(d.areas.length).toBe(86);
expect(d.through).toBe('2026-11');
expect(d.yearChange).toBeCloseTo(3.246, 3); // 12 months against the 12 before, unrounded inputs
expect(d.average12).toBe(1719);
expect(d.sales['2025']).toBe(215386);       // official total 214,912
expect(d.areas.find(a => a.n === 'Dubai World Central')).toMatchObject({ p: 1699, k: 12216 });
```

Plus `the month still in progress is left out`; `a 2025 total 3.1% from 214,912 is refused and the old data stays`; `a file with a missing column is refused`; `the same file twice returns "unchanged"`; `no exported name compares two single months`.

- [ ] **Step 2:** Implement, carrying over the area-name fixes and quality filters from the mockup's `data.js` (the test above and a snapshot of all 86 names hold it in place). Source: `https://raw.githubusercontent.com/datadubai/dubai-real-estate-dld/main/data/<file>.csv`, requested with the saved `ETag`.
- [ ] **Step 3:** `npm run import:india` and `npm run import:abudhabi` read the two CSV files, which a person fills from the official report. Each prints old and new figures side by side and refuses a move over 25% unless run with `--confirm`. Fill both files with the figures already in the approved mockup.
- [ ] **Step 4:** Add `importDubai` to `dailyJob`. `npm test` passes. Commit.

---

### Task 9: The screens, with real data

**Files:** Create everything under `web/`, `scripts/build.mjs`, `scripts/seed.mjs`, `test/sentence.test.ts`, `test/view.test.ts`, `test/browser/run.mjs`

**Interfaces:**
- Consumes: `Base`, `Live`.
- Produces: `toView(b: Base, l: Live): View`, where `View` has the same keys as the mockup's `window.D` plus `state`, `reason`, `since` and `asOf` on each price. `sentence(l: Live): { head: string; sub: string }`.

- [ ] **Step 1: Failing sentence tests.** The mockup only covered one evening, so these fix the wording for the rest of the week.

| Moment | `head` |
|---|---|
| 17 Dec 19:18 | `Qatar and the UAE closed lower, India was flat.` |
| 17 Dec 10:30, all trading | `Qatar and the UAE are down, India is flat so far.` |
| 17 Dec 13:30, India and Qatar finished | `Qatar closed lower, India was flat. The UAE is down so far.` |
| 17 Dec 06:00, nothing open yet | `On Wednesday, Qatar and the UAE closed lower, India was flat.` |
| Friday 15:00, with prices for all | `The UAE closed lower, India closed higher. Qatar is closed today.` |
| Dubai up, Abu Dhabi down | `Qatar and Abu Dhabi closed lower, Dubai closed higher, India was flat.` |
| Dubai late | Dubai is not named |
| Every market late | `No new prices yet. These are the last closes.` |
| Index moved 0.049% / 0.051% | `was flat` / `closed higher` |

`sub` at 19:18 is `Wall Street is still trading, up 2.45% so far.` With Wall Street shut it is `Wall Street closed 2.45% higher.`

- [ ] **Step 2:** Implement `sentence`. `npm test` passes.
- [ ] **Step 3: Failing test for `toView`:** built from the seed, it equals `design/mockup/data.js` for every share's price, previous close, calendar and history. A gap stays `null`.
- [ ] **Step 4:** `scripts/seed.mjs` fills the local database from `design/mockup/data.js`. `.dev.vars` takes `LOCAL=1` and an optional `FREEZE=2026-12-17T16:18:00Z`, which fixes the clock for tests and works only on localhost.
- [ ] **Step 5:** Move the mockup into the files in the map above, splitting by view and keeping markup, class names, motion and copy as approved. Replace its fixed dates (`TODAY`, `NEXT`, the Abu Dhabi headline and figures, the Sources table, the footer date) with data. Bundle the two fonts. Do not bring over `v1` or `v2`.
- [ ] **Step 6:** `web/_headers`: `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'`, plus `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`.
- [ ] **Step 7:** Port the mockup's 64 browser checks to `test/browser/run.mjs` (headless Chrome, frozen clock) and add: `no request leaves localhost`; `no console errors`. Expected: `66/66 passed`.
- [ ] **Step 8:** Compare screenshots of all five views at 1440 and 390 px with the mockup, side by side, and fix any difference not caused by live data. Commit.

---

### Task 10: When something is wrong, missing or old

**Files:** Modify `web/views/*.ts`, `web/sheet.ts`, `web/search.ts`, `web/main.ts`. Test: `test/browser/run.mjs`, `test/states.test.ts`

**Interfaces:**
- Produces: `note(q: View['shares'][number]): string | null`, the one place that words a price's condition.

- [ ] **Step 1: Failing tests,** one per row:

| Situation | On screen |
|---|---|
| Yahoo down | Last good price, its date, `Yahoo Finance is not responding` |
| Price held | Last confirmed price and `checking` |
| Two sources differ | Last confirmed price and `Two sources disagree` |
| Holiday | `Closed today` and the previous close |
| Day starts late | The line starts where prices start, `No prices before 11:00` |
| Missing session before | `since Thursday` beside the change |
| Property late | Last figures, their period, and `Overdue` in Sources |
| No saved change yet | The price, with no arrow and no 0% |
| Abu Dhabi shares | `Waiting for the free exchange sign-up` |
| No stars | `Star a share to keep it here.` |
| Our own server unreachable | The last loaded page stays, `You are offline. Prices from 14:05.` |

- [ ] **Step 2:** Implement. While the page is visible it calls `/api/live` every 5 minutes, and at once when he comes back to it. Values change in place; scroll, open panels and typed text are not touched.
- [ ] **Step 3: Following shares.** Not in the mockup, but the design says Soumil can change the list. When a search finds nothing followed, show up to 6 results under `Not followed yet` with a `Follow` button. The detail panel gets `Stop following` at the bottom. Tests: `following adds it to its market and to Shares`; `stopping removes it from stars and compare without an error`; `at 40 it says "Qatar is full at 40 shares"`.
- [ ] **Step 4:** Browser checks at 320, 390, 768, 1280 and 1920 px for the states above, by keyboard alone, and with reduced motion. All pass. Commit.

---

### Task 11: Launch

**Files:** Create `docs/running-the-app.md`, `scripts/first-load.mjs`. Delete `src/proof.ts`, `test/proof.test.ts`

- [ ] **Step 1:** `npm test`, `npm run check` and the browser checks all pass on a clean copy of the repository.
- [ ] **Step 2:** Create the live database, run the migration, set `TEAM`, `AUD` and `ALLOWED`. Confirm `LOCAL` and `FREEZE` are not set.
- [ ] **Step 3:** With Shawn's yes, deploy. Then load a year of history with `scripts/first-load.mjs`, which runs on this PC because 65 shares at once would pass the 10 ms limit. It uses the same `parseChart` and `cleanBars`, waits 2 seconds between shares, writes one SQL file per market, and loads each with `wrangler d1 execute --remote --file`. Expect about 244 closes per Qatar share, about 197 per Dubai share, and no Fridays for Dubai.
- [ ] **Step 4:** Check from outside: without login every path, including `/api/base` and the font files, gives the login page. With login, the app opens on a phone and a laptop.
- [ ] **Step 5:** `docs/running-the-app.md`, for Shawn: what to do when a feed breaks, how to load the six property updates a year, how to add a holiday, how to bring back the database from Cloudflare's 7-day history, and who to call. Commit.

---

### Task 12: One week of checking

**Files:** Create `scripts/check-week.mjs`, `docs/week-check.md`

- [ ] **Step 1:** The script prints every saved index close for the week and 3 shares per market, picked by a fixed rule (first, middle and last by position), next to an empty column.
- [ ] **Step 2:** For 5 sessions of each market, fill that column from the exchange's own website by eye. Nothing is scraped.
- [ ] **Step 3:** Pass: every close within 0.1%, every daily change within 0.02 points, no job missed, no run over 10 ms. Any miss gets a saved fixture, a failing test and a fix, and that market's week starts again.
- [ ] **Step 4:** Open it on a real iPhone in Safari and on Soumil's own phone. Then hand over.

---

## Not in this plan

**Official UAE feeds** (Dubai Financial Market, and Abu Dhabi shares). Their documents and terms are only visible after signing up, so writing steps now would be guessing. They get their own short plan once the sign-ups are approved and both exchanges confirm a private dashboard is allowed. Until then Dubai uses Yahoo without Fridays, and Abu Dhabi shows its index only.
