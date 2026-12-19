# Running Soumil's tracker

For Shawn. Every command runs in this folder, in PowerShell or Git Bash.

The app is one Vercel project with one Turso database. It reads Yahoo Finance, the St. Louis Fed and Data Dubai on a timer, checks every number against fixed rules, and keeps the last good price when something looks wrong. It costs nothing a month while it stays inside Vercel's Hobby plan and Turso's free plan.

## Going live, once

Do these in order. Steps 2 to 5 need you in the Vercel dashboard; nothing here can do them for you. Button names may differ a little from what is written here.

1. **The code on `main`.** Vercel puts the `main` branch live, and every push to `main` deploys again.
2. **The project.** In Vercel, add a new project from the GitHub repository `soumiltracker-app`. Leave the framework as "Other" and every build setting as it is: `vercel.json` sets them. Vercel deploys it at once. That copy can't sign anyone in until steps 3 to 5 are done and you redeploy in step 7.
3. **The database.** In the project, open **Storage**, create a **Turso** database from the Marketplace and connect it to this project, for **Production** only. Leave the name prefix empty. That gives the project `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Pick the region nearest Doha that Turso offers (Mumbai, if it is in the list). Then in **Settings, Functions**, set the function region to the same city, with no other region ticked (Hobby allows one). The two must be in the same place; which place matters less. `vercel.json` also pins the function to Mumbai (`bom1`): if the database is ever moved, change both. On launch day the dashboard setting had not saved and the function ran in Washington, which made every request take 1.5 to 3 seconds.
4. **The FRED key.** Make a free account at fred.stlouisfed.org and ask for an API key. It checks the S&P 500 close against a second source every day. Without it, that check is skipped.
5. **Settings.** In **Settings, Environment Variables**, add these for **Production**:

   | Name | Value |
   |---|---|
   | `PASSWORD` | The password Soumil types. At least 12 characters. Changing it signs every device out. |
   | `SECRET` | 32 or more random characters. It signs the sign-in. Changing it signs every device out too. |
   | `CRON_SECRET` | 16 or more random characters. Vercel sends it with each timed job, and the app refuses a job without it. |
   | `FRED_KEY` | The key from step 4. |

   For the two random ones, run this twice and paste each result:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   Don't add `LOCAL` or `FREEZE`. Those two are for this PC only: one skips the password, the other stops the clock.
6. **Check the code.** `npm test`, `npm run check`, `npm run check:sql` and `npm run test:browser` must all pass. `check:sql` reads every database statement the app sends with the parser Turso's server uses, which refuses some SQL the tests' SQLite runs; it needs Rust (rustup.rs).
7. **Deploy.** Push `main` to GitHub, or press **Redeploy** in Vercel. The first request sets up the database by itself: the tables, the starting list of shares, and the India and Abu Dhabi home figures.
8. **Check that the free sources answer from Vercel.** Done on 19 December 2026. The first deploy had a private `/proof` page that asked each free source once from Vercel's servers: Qatar shares, the Qatar index, Dubai shares and the Dubai home figures all answered with their latest dates. The S&P 500 cross-check answers once `FRED_KEY` is set. `/proof` was then taken out of the code, because it names the sources.
9. **A year of prices.** This loads by itself, also on a trading day. The rupee rate comes with the first visit. Each visit loads 6 shares, and the daily job at 04:00 UTC loads the rest, so give it a day. Expect about 244 closes per Qatar share and about 197 per Dubai share. The three Gulf indexes get no history: Yahoo keeps none for them, so the app saves its own from the first day. Dubai has no past Fridays.
10. **Dubai property** loads itself the next morning.
11. **Check from outside.** In a private window, open the live address: it must show only the password screen. `/api/base` must say `{"error":"Sign in first."}`. Then sign in on a phone and a laptop and check that the app opens on both. A sign-in lasts 180 days on each device.

## Every day

Nothing. Ten timed jobs save the closes of each market and run the daily checks, each twice, two hours apart, so one missed run fixes itself. On the Hobby plan Vercel runs each job once a day at some minute within its hour. The times are in `src/schedule.ts`.

Soumil's screens never name a source. To see when each one last answered, sign in and open `/api/live` on the live address: its `sources` list has one row per source, with its state and latest figure.

## When a feed breaks

You will see it in the `sources` list at `/api/live`, and Soumil sees it on the prices themselves: "Prices could not be updated. This price is from Thursday." The app never fills the gap with a guess. It shows the last good price with its date.

1. **Wait a day.** Most outages end by themselves, and the next run fills the missing close.
2. **Is it them or us?** Open `https://query1.finance.yahoo.com/v8/finance/chart/QNBK.QA?range=1d&interval=5m` in a browser.
   - No answer, or an error: Yahoo is down or blocking. Wait.
   - A normal answer: the problem is ours. Open the project's **Logs** in Vercel, then open the app to see the error as it happens. The free plan keeps only recent logs.
3. **Yahoo changed its format.** Save the new answer as a file in `test/fixtures/`, write a test in `test/yahoo.test.ts` that fails on it, fix `src/feeds/yahoo.ts` until it passes, then `npm test` and deploy.
4. **Missing days after a long outage.** Put `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in a file called `.env` in this folder, one `NAME=value` per line. Both are on the database's page under **Storage** in Vercel. Then `npm run fill-gaps -- --live`. It takes about 3 minutes, adds the missing closes and never changes a close that is already saved. `.env` is never committed.
5. **A share split.** When Yahoo lists the split, the app reloads that share's year of prices by itself. When Yahoo has not listed it yet, the jump is held as "checking". If a share is still "checking" the next day, look for a split on the exchange's site, then stop following the share and follow it again from the search box: that reloads its year of prices, adjusted for the split.
6. **FRED says no.** The key may have expired. Get a new one, put it in `FRED_KEY` in Vercel's settings, and redeploy.
7. **Dubai property overdue.** Data Dubai publishes its files on GitHub (`datadubai/dubai-real-estate-dld`). If the file moved, update the address in `src/property/dubai.ts`.

## The six property updates a year

India comes every 3 months, Abu Dhabi every 6. Each update is one file, one command and a deploy.

**India** (National Housing Bank RESIDEX, one release per quarter, about three months after the quarter ends):
1. Open the RESIDEX portal, residex.nhbonline.org.in, and read each city's price per square foot for the new quarter. National Housing Bank announces each release on nhb.org.in.
2. Add one row per city to `data/india.csv`: `city,quarter_end,price_sqft,year_change,valuations`.
3. `npm run import:india` prints the old and new figures side by side and saves the new ones to this PC's copy (the one `npm run dev` shows). A move over 25% stops it: check that line against the report, then run `npm run import:india -- --confirm`.
4. Commit the file and deploy. The live app saves the new figures on its first request after the deploy. To compare with the live figures first, run `npm run import:india -- --live` (it needs the `.env` from "Missing days" above, and only reads).

**Abu Dhabi** (Abu Dhabi Real Estate Centre report, each half year):
1. Add the four rows for the half year to `data/abu-dhabi.csv`: `measure,period,year_change`, with the period written like `2027-H1`.
2. `npm run import:abudhabi`, the same way.
3. Commit the file and deploy.

A correction to figures already live works the same way: fix the CSV, check, commit, deploy.

## Adding a holiday

Open `src/holidays.ts`. Each exchange has a link to its own holiday page and three lists:

- `closed`: dates the exchange has published. Add `'2027-01-26': 'Republic Day'`.
- `unsure`: expected dates it has not published yet. Move a date to `closed` once it appears on the exchange's page.
- `hours`: published short days, in the exchange's local time.

Change `checked` to today's date, then run `npm test`, commit and deploy.

Still to load: the 2027 lists for India and the UAE once they are published, and each Eid as its exchange confirms it a few days before.

## If the database is lost

Almost everything comes back by itself: the closes with `npm run fill-gaps -- --live`, the India and Abu Dhabi figures on the next deploy, Dubai the next morning, today's prices on the next visit. Only Soumil's own changes live nowhere else: the shares followed or unfollowed in the app, and the stars. Turso's dashboard has its own restore points for the database; look there first.

## Changing the code

`npm test`, `npm run check` and `npm run test:browser`, then commit and deploy.

To see the app on this PC, run `npm run dev` and open http://localhost:4321. It builds the pages and serves them the way Vercel does, from the copy of the database in `.data/local.db`. On this PC there is no password. A new, empty copy sets itself up on the first visit, the same way the live app does, and fills a year of prices over the first visits.

## Who to ask

| What | Who |
|---|---|
| Feeds, property updates, holidays | Shawn, unless you and Soumil agree someone else |
| The password | Whoever owns the Vercel project. Change `PASSWORD` in its settings and redeploy: every device has to sign in again with the new one |
| Vercel and Turso themselves | No phone support on the free plans. Each has a status page for outages |
| Yahoo Finance | No support. It is a free, unofficial source, which is why every number is checked |
| Is a close right? | The exchange's own website: Qatar Stock Exchange, Dubai Financial Market, Abu Dhabi Securities Exchange, NSE India, NYSE and Nasdaq |
| Official UAE feeds | Dubai Financial Market and Abu Dhabi Securities Exchange, after the free sign-ups |
