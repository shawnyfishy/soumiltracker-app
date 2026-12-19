# Running Soumil's tracker

For Shawn. Every command runs in this folder, in PowerShell or Git Bash.

The app is one Cloudflare Worker with one database. It reads Yahoo Finance, the St. Louis Fed and Data Dubai on a timer, checks every number against fixed rules, and keeps the last good price when something looks wrong. It costs nothing a month while it stays inside Cloudflare's free plan.

## Going live, once

Do these in order. Steps 1 to 4 need a person; nothing here can do them for you.

1. **Cloudflare account.** Make a free account, then run `npx wrangler login` and approve it in the browser.
2. **The database.** Run `npx wrangler d1 create soumil`. Copy the `database_id` it prints into `wrangler.jsonc` in place of the zeros, then run `npx wrangler d1 migrations apply soumil --remote`.
3. **The login.** In the Cloudflare dashboard, turn on Zero Trust on the Free plan. It asks for payment details but charges nothing. Add an Access application for the Worker's `workers.dev` address and allow two emails: Soumil's and yours. Note the team address (`https://<team>.cloudflareaccess.com`) and the application's AUD tag.
4. **The FRED key.** Make a free account at fred.stlouisfed.org and ask for an API key. It checks the S&P 500 close every day.
5. **Settings.** Run each line and paste the value when asked:
   ```
   npx wrangler secret put TEAM       the team address from step 3
   npx wrangler secret put AUD        the AUD tag from step 3
   npx wrangler secret put ALLOWED    the two emails, separated by a comma
   npx wrangler secret put FRED_KEY   the key from step 4
   ```
   Then `npx wrangler secret list` must show those four and nothing called `LOCAL` or `FREEZE`. Those two are for this PC only: one skips the login, the other stops the clock.
6. **Check the code.** `npm test`, `npm run check` and `npm run test:browser` must all pass.
7. **Deploy.** `npx wrangler deploy`.
8. **Check that the free sources answer from Cloudflare.** Log in and open `/proof` on the live address. Every row needs status 200 and a recent date. Then delete `src/proof.ts`, `test/proof.test.ts`, the `/proof` line in `src/index.ts` and `'/proof'` in `test/worker.test.ts`, run `npm test`, commit and deploy again.
9. **A year of prices.** `node scripts/first-load.mjs --live`. It takes about 4 minutes and prints a table per market. Expect about 244 closes per Qatar share and about 197 per Dubai share. The three Gulf indexes show 1 close: Yahoo keeps no history for them, so the app saves its own from that day on. Dubai shows no Fridays, except the launch day itself if it is a Friday after the close.
10. **Property.** `npm run import:india -- --live` and `npm run import:abudhabi -- --live`. Dubai loads itself the next morning.
11. **Check from outside.** In a private window, without logging in, open the address, `/api/base` and `/fonts/literata-latin-opsz-normal.woff2`. Each must show Cloudflare's login page. Then log in on a phone and a laptop and check that the app opens on both.

## Every day

Nothing. Five timed jobs save the closes of each market and run the daily checks, each twice, two hours apart, so one missed run fixes itself. Soumil's screens never name a source. To see when each one last answered, log in and open `/api/live` on the live address: its `sources` list has one row per source, with its state and latest figure.

## When a feed breaks

You will see it in the `sources` list at `/api/live`, and Soumil sees it on the prices themselves: "Prices could not be updated. This price is from Thursday." The app never fills the gap with a guess. It shows the last good price with its date.

1. **Wait a day.** Most outages end by themselves, and the next run fills the missing close.
2. **Is it them or us?** Open `https://query1.finance.yahoo.com/v8/finance/chart/QNBK.QA?range=1d&interval=5m` in a browser.
   - No answer, or an error: Yahoo is down or blocking. Wait.
   - A normal answer: the problem is ours. Run `npx wrangler tail` and open the app to see the error.
3. **Yahoo changed its format.** Save the new answer as a file in `test/fixtures/`, write a test in `test/yahoo.test.ts` that fails on it, fix `src/feeds/yahoo.ts` until it passes, then `npm test` and deploy.
4. **Missing days after a long outage.** `node scripts/first-load.mjs --live` adds the missing closes. It never changes a close that is already saved.
5. **A share split.** When Yahoo lists the split, the app reloads that share's year of prices by itself. When Yahoo has not listed it yet, the jump is held as "checking". If a share is still "checking" the next day, look for a split on the exchange's site, then stop following the share and follow it again from the search box: that reloads its year of prices, adjusted for the split.
6. **FRED says no.** The key may have expired. Get a new one and run `npx wrangler secret put FRED_KEY`.
7. **Dubai property overdue.** Data Dubai publishes its files on GitHub (`datadubai/dubai-real-estate-dld`). If the file moved, update the address in `src/property/dubai.ts`.

## The six property updates a year

India comes every 3 months, Abu Dhabi every 6. Each update is one file and one command.

**India** (National Housing Bank RESIDEX, one release per quarter, about three months after the quarter ends):
1. Open the RESIDEX portal, residex.nhbonline.org.in, and read each city's price per square foot for the new quarter. National Housing Bank announces each release on nhb.org.in.
2. Add one row per city to `data/india.csv`: `city,quarter_end,price_sqft,year_change,valuations`.
3. `npm run import:india` loads this PC's copy first (the one `npm run dev` shows) and prints old and new figures side by side. Read them.
4. `npm run import:india -- --live` loads the real app. A move over 25% stops it: check that line against the report, then add `--confirm`.
5. Commit the file.

**Abu Dhabi** (Abu Dhabi Real Estate Centre report, each half year):
1. Add the four rows for the half year to `data/abu-dhabi.csv`: `measure,period,year_change`, with the period written like `2027-H1`.
2. `npm run import:abudhabi` (this PC's copy), then `npm run import:abudhabi -- --live`, the same way.
3. Commit the file.

## Adding a holiday

Open `src/holidays.ts`. Each exchange has a link to its own holiday page and three lists:

- `closed`: dates the exchange has published. Add `'2027-01-26': 'Republic Day'`.
- `unsure`: expected dates it has not published yet. Move a date to `closed` once it appears on the exchange's page.
- `hours`: published short days, in the exchange's local time.

Change `checked` to today's date, then run `npm test`, commit and deploy.

Still to load: the 2027 lists for India and the UAE once they are published, and each Eid as its exchange confirms it a few days before.

## Bringing the database back

Cloudflare keeps 7 days of the database's history on the free plan.

1. Pick a moment before the problem, in UTC: `npx wrangler d1 time-travel info soumil --timestamp=2027-01-10T08:00:00Z`.
2. Restore it: `npx wrangler d1 time-travel restore soumil --timestamp=2027-01-10T08:00:00Z`. Everything after that moment is lost, including closes, so run `node scripts/first-load.mjs --live` afterwards to add the missing days back.

For anything older than 7 days, keep your own copy: once a month, `npx wrangler d1 export soumil --remote --output=backup-2027-01.sql`, and store it outside this folder.

## Changing the code

`npm test`, `npm run check` and `npm run test:browser`, then `npx wrangler deploy`.

To see the app on this PC with real prices, first fill this PC's copy of the database, once:
```
npx wrangler d1 migrations apply soumil --local
node scripts/first-load.mjs
npm run import:india
npm run import:abudhabi
```
Then `npm run dev` and open http://localhost:4321. All of these use the same copy, in `.wrangler/state`. The file `.dev.vars` sets `LOCAL=1`, which skips the login on this PC only; it is never sent to Cloudflare. On a new PC, create it with that one line.

## Who to ask

| What | Who |
|---|---|
| Feeds, property updates, holidays | Shawn, unless you and Soumil agree someone else |
| The login, emails allowed in | Whoever owns the Cloudflare account. Edit the Access application, then `npx wrangler secret put ALLOWED` |
| Cloudflare itself | No phone support on the free plan. cloudflarestatus.com for outages, community.cloudflare.com for questions |
| Yahoo Finance | No support. It is a free, unofficial source, which is why every number is checked |
| Is a close right? | The exchange's own website: Qatar Stock Exchange, Dubai Financial Market, Abu Dhabi Securities Exchange, NSE India, NYSE and Nasdaq |
| Official UAE feeds | Dubai Financial Market and Abu Dhabi Securities Exchange, after the free sign-ups |
