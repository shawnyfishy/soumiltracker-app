# Moving Soumil's tracker to Vercel: design

Approved by Shawn on 19 December 2026 ("Go ahead", after the plan in chat).

## Why

Shawn deploys all his sites on his own Vercel account and wants this one there too. The app was built for
Cloudflare: its database, its timed jobs and its login are Cloudflare's own. Everything else (the screens, the
price rules, the feeds, the tests) is plain TypeScript and moves unchanged.

## Goals

- Runs on Shawn's Vercel account, Hobby plan, at no monthly cost.
- Live prices while Soumil has the app open, exactly as now: each open market read at most every 5 minutes.
- Every market's close saved by a timed job each trading day, with a second run as a backup.
- A private app: nothing but the empty page shell loads without the password.
- Launch takes Shawn three steps: install Turso from Vercel's Marketplace, set three secrets, deploy.
- Every existing check stays green: the unit tests, the browser checks, type checks.

## Non-goals

- No change to what Soumil sees, apart from the password screen.
- No sign-out button, no second user, no password reset screen. Changing the password or the signing key is how
  access is withdrawn.
- No paid Vercel features (Password Protection, per-minute crons).

## Anti-goals

- Any figure, source name or internal wording shown to Soumil that was removed on 19 December.
- A login that fails open: a missing or weak secret must lock the app, not open it.
- A launch that needs Shawn to run scripts from a terminal.

## Constraints (Vercel Hobby, read 19 December 2026)

- Cron jobs: at most once a day each, run somewhere within the scheduled UTC hour, numbers only (no `MON-FRI`),
  production only, called with GET and `Authorization: Bearer <CRON_SECRET>`. No retries. Up to 100 jobs.
- Functions: 300 s at most, 2 GB, 1 million calls and 4 hours of CPU a month.
- Terms: Hobby is for personal or non-commercial use. Shawn was told and chose it.
- Turso free plan: 5 GB, 500 million rows read and 10 million written a month, 100 databases. The app's daily
  jobs keep it in use, so idle-database rules do not apply.

## Approaches considered

1. **Turso (SQLite) with a thin adapter that answers the way Cloudflare's database did. Chosen.** The SQL in
   `src/store.ts` already runs on SQLite, so it moves unchanged; only the type name changes. Tests run on a real
   SQLite file instead of Cloudflare's test runtime.
2. Neon (Postgres). Every query would be rewritten (`json_each`, `->>`, `INSERT OR REPLACE`, `WITHOUT ROWID`),
   for no gain. Dropped.
3. Vercel's own login (Vercel Authentication). Soumil would need a Vercel account, and Hobby allows one outside
   user. Password Protection is paid. Dropped for an in-app password.

For the function itself, Vercel's `api/` folder convention was weighed against the Build Output API. The code
imports `.ts` files by their full name, which Vercel's own TypeScript build may not resolve. The build therefore
writes `.vercel/output` itself, with one function bundled by esbuild (already used for the page): what is tested
here is byte for byte what Vercel runs.

## The design

**One function, one entry.** `src/app.ts` takes a web `Request` and returns a `Response`: the timed jobs, the
password, the private check, then the existing `api()` and `/proof`. `src/node.ts` turns Node's request and
response into those, for both Vercel (`src/vercel.ts`, Turso over HTTPS) and this PC (`scripts/serve.ts`, a
SQLite file). Static files are served by Vercel's CDN, so the app no longer serves them.

**Database.** `src/db.ts` defines `Db`, the part of Cloudflare's database shape the code uses (`prepare`,
`bind`, `run`, `all`, `first`, `batch`), over a libSQL client. `batch` stays one round trip and one
transaction. The app creates its own tables on first use: the migration files are bundled into the function and
applied once, recorded in a `migrations` table.

**Starting data, without scripts.** On first use the app adds the starting list of shares and indexes if none is
followed, and saves the India and Abu Dhabi property figures bundled from `data/*.csv` when they are newer than
the saved ones. A year of closes is loaded for any followed share that has none: a few per visit while the page
is open (the page already asks again at once when told more is waiting), and the rest in the daily job. Each
share is tried at most once a week, because Yahoo keeps no history for the Gulf indexes.

**Timed jobs.** Ten entries, each once a day, an hour after the close with a backup two hours after that:

| Job | Runs (UTC hour) | Days (0 = Sunday) |
|---|---|---|
| India close | 11, 13 | 1-5 |
| Qatar close | 11, 13 | 0-4 |
| Dubai and Abu Dhabi close | 12, 14 | 1-5 |
| USA close | 22 that day, 0 the next | 1-5, then 2-6 |
| Daily (rupee, S&P check, Dubai homes, missing history) | 4, 6 | every day |

Each calls `/api/jobs/<name>/<1|2>`. A visit after a close still saves it at once, as now.

**Password.** Shawn sets `PASSWORD` (at least 12 characters) and `SECRET` (at least 32) in Vercel. Every
`/api/` and `/proof` request needs a signed cookie: expiry plus an HMAC-SHA256 of it, `HttpOnly; Secure;
SameSite=Strict`, 180 days. Without one, the API answers 401 and the page shows a password screen in the app's
own style. Wrong passwords are counted in the database; after 20 in an hour, none is accepted until the hour is
over. Requests that change something must come from the app's own address, as now. On this PC, `LOCAL=1` on
`localhost` skips the password, as before.

**Headers.** The page's security headers (Content-Security-Policy, noindex, no referrer) move from Cloudflare's
`_headers` file into the route list of `.vercel/output/config.json`.

**This PC.** `npm run dev` builds, then serves `.vercel/output/static` and the function on port 4321 from
`.data/local.db`, which starts as a copy of the current Cloudflare local data. The browser checks run the same
server on 8791 from `.data/mockup.db`, plus a second server with a password to check the password screen.

## What could not be checked before the first deploy

- That Vercel deploys the `.vercel/output` folder the build writes. It is the documented Build Output API.
- That Yahoo answers from Vercel's servers. `/proof`, behind the password, answers it on day one.
- That routed requests reach the function with their original path. The function reads the path from the URL and
  falls back to a `__path` query the route adds, so either behaviour works.

## Left to the builder

File names inside `scripts/` and `test/`, the wording of comments and docs, and anything above not pinned to a
value.
