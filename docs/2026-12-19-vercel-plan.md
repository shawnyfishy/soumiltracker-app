# Moving to Vercel: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The tracker runs on Vercel Hobby with a Turso database, ten daily cron jobs and an in-app password, behaving as it does on Cloudflare today.

**Architecture:** One web-standard handler (`src/app.ts`) behind a Node adapter (`src/node.ts`), deployed as one function by a Build Output API folder the build writes itself. A thin adapter (`src/db.ts`) gives the existing SQL a Cloudflare-shaped database over libSQL.

**Tech Stack:** TypeScript on Node 24, `@libsql/client` 0.18, esbuild, vitest 4.1 (Node pool), headless Chrome for browser checks.

**Spec:** `docs/2026-12-19-vercel-design.md`

## Global Constraints

- Branch `to-vercel`. Never push, never deploy, never create accounts or enter tokens.
- Nothing shown to Soumil names a source, a tool, a host or an internal step (the 19 December rule; the browser `leak()` sweep enforces it).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Imports keep their `.ts` endings; code stays erasable-syntax-only, so Node runs `scripts/*.ts` directly.
- Secrets: `PASSWORD` at least 12 characters, `SECRET` at least 32, `CRON_SECRET` at least 16. Shorter or missing means locked.
- Cookie: name `s`, `HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=15552000`.
- Wrong passwords: 20 in the last hour locks the password until the hour has passed.
- Cron table exactly as in the spec; paths `/api/jobs/<india|qatar|uae|usa|daily>/<1|2>`.
- `npm run dev` serves on port 4321.

## Review Focus

1. A request with a cookie signed by an old `SECRET`, or an expired one, must get 401, never data.
2. A cron call without the bearer, or with `CRON_SECRET` unset, must run nothing.
3. Starting from an empty Turso database the app must create its tables, its list and its property figures, then fill history without the page breaking meanwhile.
4. Two cold starts at once must not apply the migrations twice (each statement is idempotent or guarded).
5. The page must show the password screen, not an error, when the first load gets 401, and again if a later poll does.

---

### Task 1: SQLite underneath, Cloudflare's shape on top

**Files:**
- Create: `src/db.ts`, `src/schema.ts`
- Delete: `migrations/0001_start.sql` (its SQL moves to `src/schema.ts` unchanged)
- Modify: every `D1Database` in `src/`, `scripts/mockup-seed.ts`, `test/` becomes `Db`; `src/env.d.ts` (`DB: Db`); `test/db.ts`; `test/worker.test.ts` (no `cloudflare:test`); `vitest.config.ts`; `tsconfig.json` (types `node`, drop worker types)
- Test: `test/db.test.ts`

**Interfaces:**
- Produces: `type Db` with `prepare(sql): Stmt` and `batch(list: Stmt[]): Promise<Result[]>`; `Stmt` with `bind(...args): Stmt`, `run()`, `all<T>()`, `first<T>(column?)`; `Result<T> = { results: T[]; meta: { changes: number } }`; `fromClient(client: Client): Db`; `ensureTables(db: Db): Promise<void>` (once per `Db`, memoized); `MIGRATIONS: { name: string; sql: string }[]` in `src/schema.ts`.

- [ ] **Step 1:** Write `test/db.test.ts`: `all` returns plain objects; `first('body')` returns the column or `null`; `run().meta.changes` counts rows; `batch` is atomic (a failing second statement leaves the first undone); `ensureTables` twice applies each migration once (`SELECT count(*) FROM migrations` equals `MIGRATIONS.length`).
- [ ] **Step 2:** Run `npx vitest run test/db.test.ts`. Expected: FAIL, `src/db.ts` missing.
- [ ] **Step 3:** Implement `src/db.ts` over `Client` (`execute` for single statements, `batch(…, 'write')` for lists) and `src/schema.ts`. `ensureTables` creates `migrations(name TEXT PRIMARY KEY)` and applies each missing migration with `executeMultiple` semantics through one `batch`.
- [ ] **Step 4:** Swap the test harness: `test/db.ts` `emptyDb()` opens a libSQL file per test worker under the OS temp folder, runs `ensureTables`, clears the tables; `counted()` unchanged. Plain Node vitest config. Rename the type everywhere.
- [ ] **Step 5:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: all pass (341 plus the new ones).
- [ ] **Step 6:** Commit "Run the database on SQLite (Turso) instead of Cloudflare's".

### Task 2: The password

**Files:**
- Modify: `src/auth.ts` (replaces the Cloudflare Access check), `src/schema.ts` (migration `0002_wrong_tries`: `CREATE TABLE wrong_tries (at INTEGER NOT NULL)`), `src/env.d.ts` (`PASSWORD`, `SECRET`, `CRON_SECRET`; drop `TEAM`, `AUD`, `ALLOWED`), `package.json` (drop `jose`)
- Test: `test/auth.test.ts` (rewritten)

**Interfaces:**
- Produces: `signedIn(req: Request, env: Env, now: number): Promise<boolean>`; `login(req: Request, env: Env, db: Db, now: number): Promise<Response>` (204 with `Set-Cookie`, 401 `{ error: 'That password is not right.' }`, 429 `{ error: 'Too many tries. Try again in an hour.' }`, 403 for a foreign `Origin`, 503 `{ error: 'The app is not set up yet.' }` when secrets are missing or short); `sameOrigin(req: Request): boolean`; `isLocal(req, env)` unchanged.

- [ ] **Step 1:** Tests: right password sets a cookie that `signedIn` accepts; a tampered, expired or other-`SECRET` cookie is refused; missing or short `PASSWORD`/`SECRET` locks both; 20 wrong tries lock out the right password, and an hour later it works; a POST from another `Origin` is refused; `LOCAL=1` works only on `localhost`/`127.0.0.1`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement with `crypto.subtle` HMAC-SHA256; compare the HMACs of the given and the real password byte by byte.
- [ ] **Step 4:** Run `npx vitest run`. Expected: all pass.
- [ ] **Step 5:** Commit "A password of our own instead of Cloudflare's login".

### Task 3: One entry for the function, and the timed jobs

**Files:**
- Create: `src/app.ts`, `src/schedule.ts`
- Delete: `src/index.ts`
- Modify: `src/jobs.ts` (job table keyed by name, not cron), `src/proof.ts` (comment only)
- Test: `test/app.test.ts` (replaces `test/worker.test.ts`), the schedule test in `test/jobs.test.ts`

**Interfaces:**
- Consumes: `signedIn`, `login`, `isLocal` (Task 2); `ensureTables` (Task 1).
- Produces: `handle(req: Request, env: Env, db: Db): Promise<Response>`; `SCHEDULE: { path: string; schedule: string; job: JobName }[]` (10 entries, the spec's table); `JOBS: Record<JobName, (d: Deps) => Promise<void>>` with `JobName = 'india' | 'qatar' | 'uae' | 'usa' | 'daily'`.

- [ ] **Step 1:** Tests: `/api/jobs/india/1` without or with a wrong bearer is 401 and runs nothing; with `CRON_SECRET` unset is 401; with the right one runs the job; an unknown job is 404; a failing job logs its message under the job name and answers 500; without a cookie `/api/base`, `/api/live` and `/proof` are 401 with `Cache-Control: private, no-store` and no data; `LOCAL`/`FREEZE` do nothing on a real address; locally the frozen time answers; an inside fault gives the plain message. Schedule test: 10 entries, every path maps to a job, each schedule has one number for minute and hour (Hobby), no day names, each close job's hour is after its market's close in both winter and summer time.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The path comes from the URL, or from the `__path` query when the route added one (strip it before `api()` sees the URL).
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: pass.
- [ ] **Step 5:** Commit "One entry for Vercel, with ten daily jobs".

### Task 4: Starting from an empty database

**Files:**
- Create: `src/start.ts`
- Modify: `src/app.ts` (calls `start` once per `Db`), `src/api.ts` (`/api/live` fills a little history), `src/jobs.ts` (daily job fills the rest), `src/store.ts` (`missingHistory`)
- Test: `test/start.test.ts`

**Interfaces:**
- Produces: `start(d: Deps): Promise<void>` (tables, starting list when nothing is followed, bundled India and Abu Dhabi figures when newer); `fillHistory(d: Deps, most: number): Promise<boolean>` (true when more remain); `PER_VISIT_HISTORY = 6`; each symbol tried at most once a week through `claim('history:'+symbol, 7 days)`.

- [ ] **Step 1:** Tests: an empty database gets the starting list and both property figures; a saved newer figure is kept; `fillHistory(d, 6)` loads six and reports more; a symbol with no Yahoo history is not asked again within the week; a frozen clock fills nothing; `/api/live` answers `more: true` while history is missing.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The CSVs are read at build time: `src/start.ts` imports them through a generated `src/bundled.ts` written by the build, or `?raw` in tests (pick one and ledger it).
- [ ] **Step 4:** Run `npx vitest run`. Expected: pass.
- [ ] **Step 5:** Commit "The app sets itself up on an empty database".

### Task 5: Node adapter, Vercel output, local server

**Files:**
- Create: `src/node.ts`, `src/vercel.ts`, `scripts/serve.ts`, `vercel.json`
- Modify: `scripts/build.mjs` (writes `.vercel/output`), `package.json` (scripts; drop `wrangler` and `@cloudflare/vitest-plugin`), `.gitignore` (`.vercel`, `.data`, `.env`)
- Delete: `wrangler.jsonc`, `.dev.vars` handling, `web/_headers` (headers move into `config.json`)
- Test: `test/node.test.ts`, `test/build.test.ts`

**Interfaces:**
- Produces: `nodeHandler(getDb: () => Db, env: Env): (req: IncomingMessage, res: ServerResponse) => Promise<void>`; `.vercel/output/config.json` with `version: 3`, a header route, the API route `{ src: '^/(api(?:/.*)?|proof)$', dest: '/api?__path=/$1' }`, `{ handle: 'filesystem' }`, and `crons` from `SCHEDULE`; `.vercel/output/functions/api.func/{index.js, package.json, .vc-config.json}` with `runtime: 'nodejs24.x'`, `handler: 'index.js'`, `launcherType: 'Nodejs'`.

- [ ] **Step 1:** Tests: `nodeHandler` passes method, headers, body and every `Set-Cookie`; the built `config.json` has the 10 crons and the security headers; the bundle imports in Node and answers `/api/base` with 401 and no data.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `scripts/serve.ts` serves `.vercel/output/static` with the same headers and sends API paths to `nodeHandler` over `file:` SQLite (`--db`, `--port`, `--freeze`).
- [ ] **Step 4:** `npm run build`, `npx vitest run`, `npm run check`. Expected: pass. `npm run dev` answers 200 on 4321.
- [ ] **Step 5:** Commit "Build for Vercel and serve the same build on this PC".

### Task 6: The password screen, and the browser checks on the new server

**Files:**
- Modify: `web/main.ts`, `web/style.css`, `scripts/seed.mjs` (libSQL file `.data/mockup.db`), `test/browser/run.mjs`
- Test: browser checks in `test/browser/run.mjs`

- [ ] **Step 1:** Browser checks on a second server with a password: the form shows; a wrong password says "That password is not right."; the right one opens Today; a reload stays signed in; the leak sweep covers the password screen.
- [ ] **Step 2:** Run `npm run test:browser`. Expected: the new checks FAIL, the old ones pass on the new server.
- [ ] **Step 3:** Implement the screen and the 401 handling at first load and on later polls.
- [ ] **Step 4:** `npm run test:browser`. Expected: all pass, all widths.
- [ ] **Step 5:** Commit "Password screen in the app's own style".

### Task 7: Scripts, local data, docs

**Files:**
- Modify: `scripts/import-property.mjs`, `scripts/check-week.mjs` (libSQL; `--live` reads `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` from `.env`), `docs/running-the-app.md`, `docs/build-decisions.md`, code comments that name Cloudflare
- Delete: `scripts/first-load.mjs`
- One-off, not committed: copy `.wrangler/state` data into `.data/local.db`

- [ ] **Step 1:** Copy the local data; `npm run dev`; the page on 4321 shows the same figures as before.
- [ ] **Step 2:** Rewrite the launch steps for Vercel: install Turso from the Marketplace, set `PASSWORD`, `SECRET`, `CRON_SECRET` (and optional `FRED_KEY`), deploy, open `/proof` once.
- [ ] **Step 3:** `git grep -i -E "cloudflare|wrangler|d1database"` finds only history in the design docs.
- [ ] **Step 4:** Full run: `npx vitest run`, `npm run check`, `npm run test:browser`. Expected: all pass.
- [ ] **Step 5:** Commit "Scripts and docs for Vercel".
