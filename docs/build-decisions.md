# Decisions made during the build

Every call the build made that the plan did not spell out, in the order they were made, with what it costs if it turns out wrong. The last section lists small problems the final review found that were left for later.

## Task 1

- **Test pool package is @cloudflare/vitest-plugin 1.12, not vitest-pool-workers.** Cloudflare renamed it, old one is frozen with known vulnerabilities. *If wrong:* Costs nothing, same team and API.
- **S&P check reads FRED's official API (api.stlouisfed.org) with a free key in FRED_KEY, not the website CSV.** The website stalls Cloudflare's runtime on every attempt (8 of 8 timed out), the API answers. *If wrong:* Needs one more free sign-up; without it that check shows "waiting".
- **FRED key is read from env FRED_KEY; a missing key is "waiting", never a failure.** Same reason. *If wrong:* None.
- **Tasks 6, 7 and 10 are also built before the proof runs on Cloudflare.** They are plain code tested in Cloudflare's own runtime locally, only launch truly needs the proof. *If wrong:* If Cloudflare is refused by Yahoo, the host-specific parts (schedules, D1 calls, login) are reworked.

## Task 3

- **lastFred reads FRED's official JSON, not the CSV.** Follows the Task 1 ruling. *If wrong:* None.
- **Yahoo's float noise (18.68000030517578) is undone losslessly when read.** Spec says full precision; the shortest number that round-trips is what the exchange published. *If wrong:* None.

## Task 5

- **One extra table, claims, holds the refresh timers, and store.ts also has saveRates, rates and checks.** The plan's interface list left out rates and reading the log. *If wrong:* None.
- **Price history for the screens goes back 13 months.** Spec shows one year and the yearly change needs the close a year ago. *If wrong:* Older closes stay saved, only the screen text is shorter.

## Task 6

- **Reading and checking a market lives in src/prices.ts, used by both the timed jobs and the live refresh.** One set of rules for both. *If wrong:* None.
- **A second reading is timed from when we read it, not from the price's own time.** After the close Yahoo repeats the same time, so a held price could never be confirmed. *If wrong:* None.
- **If Yahoo still reports a changed last close at the second run after the close, its corrected close is taken and logged.** Otherwise that share would be frozen until someone repaired it. *If wrong:* A wrong correction by Yahoo would be shown.
- **The last-close check covers indexes too (tested live: one request returns them).** Spec rule 3 says the feed, not only shares; Gulf indexes have no history so they stay unchecked. *If wrong:* None.
- **When FRED disagrees, our close for that day is removed and the close before it is shown.** Spec rule 5, keep the last confirmed value. *If wrong:* One day's S&P change would read 'since' an earlier day.
- **A confirmed jump beyond the limit carries a note about a possible split or bonus issue.** Qatar companies issue bonus shares Yahoo may not mark as a split. *If wrong:* None.
- **loadHistory takes the whole instrument, not only its symbol.** It needs the market to leave out an unfinished session. *If wrong:* None.

## Task 7

- **Live carries no phases or next openings; the page works them out from the same calendar file.** A page left open past a close would otherwise show an old answer. *If wrong:* None.
- **Opening the page 20 minutes after a close that no job saved also saves that close.** One more chance not to lose a day. *If wrong:* None.
- **Base also carries the usual daily volume, and each source row its exact time.** The approved screens show both. *If wrong:* None.
- **Every path, pages and fonts included, passes the Worker's own login check.** A wrong Cloudflare setting then opens nothing. *If wrong:* Page files count towards the 100,000 free requests a day.
- **One visit reads at most two markets and the page asks again at once for the rest.** All five took 7 ms on this fast PC against a 10 ms limit. *If wrong:* Prices of the last two arrive about a second later.

## Task 8

- **buildDubai also takes today's date.** The month in progress cannot be left out without it. *If wrong:* None.
- **Dubai is overdue 21 days after the end of the month after its newest one.** 21 days after the newest month itself would cry overdue every month. *If wrong:* A frozen file shows as overdue up to 4 weeks later.
- **Exact halves round up, the mockup rounded them to even.** 49 figures differ by one in the last digit. *If wrong:* None.
- **Home types with no known label are skipped, and fewer than 60 areas is refused.** A shortened file must not replace good figures. *If wrong:* None.

## Task 9

- **A share's usual day is the average volume of the 63 sessions before the newest, leaving out days with no volume.** That is how the approved mockup worked out its figure. *If wrong:* Usual day differs from a site that averages over a different span.
- **Before 06:00 in Doha the day panel shows the day before, fully played.** The mockup covered one evening only, and an empty morning panel shows nothing true. *If wrong:* Soumil sees yesterday's lanes until 06:00.
- **Added web/state.ts (data, clock, choices), web/parts.ts (templates shared by views), scripts/mockup-seed.ts (shared by the view test and the seed) and scripts/check-web.mjs, beyond the file map.** Several views and the tests need the same pieces. *If wrong:* None.
- **The moved screens are checked for missing names, imports and syntax only; view.ts and sentence.ts are checked strictly.** The mockup's code was plain JavaScript and typing it fully would rewrite approved code. *If wrong:* A type mistake in a screen is caught by the browser checks, not by tsc.
- **A share's Open row is called First price, as the plan's findings say; the index card keeps the approved wording.** Yahoo has no opening price for shares. *If wrong:* An index's Open may be its first 5-minute price.
- **A day-panel lane says closed all day when its market has no session, waiting for a price after the open, and opens HH:MM before it.** The mockup never showed a shut market. *If wrong:* Wording only.
- **The page asks for prices every 60 s while shown, after 1.5 s when the Worker says more are due, and when shown again; it redraws in place only when something changed, never while dragging, typing, searching or reading a detail, and keeps table sorting.** The Worker refreshes each market at most every 5 minutes. *If wrong:* Up to a minute's delay, and about 1,440 small API calls a day per open tab.
- **Stars are saved on the server in the order starred; the compare list stays on each device.** The plan keeps compare local. *If wrong:* Compared shares do not follow Soumil between phone and laptop.
- **Sources shows the time of the last price, not the session close (Abu Dhabi index 13:58, not 14:00).** That is when the figure is from. *If wrong:* Wording only.
- **The mockup seed fills .wrangler/mockup, separate from the real local database; it uses the mockup's usual day for older volumes and saves no 17 December close for the USA, which was still trading.** Seed only, never in the real app. *If wrong:* None.
- **Pages and fonts keep Cloudflare's default cache header (public, max-age=0, must-revalidate).** They hold no prices, every request still passes the login check, and prices are private, no-store. *If wrong:* A shared proxy could keep the empty page shell.
- **Screens render the data they have; guards for missing Dubai, India or Abu Dhabi figures and missing previous closes are Task 10's (Review Focus 5).** The brief gives that work to Task 10. *If wrong:* Until Task 10 lands, a property page with no figures loaded fails to draw. (Task 10 missed it; the final review found it and it is fixed.)

## Task 10

- **Today's line keeps only moments from the price's own day, and the first price comes from those moments.** On 17 December Yahoo sent Wednesday's Qatar line with Thursday's price (QNB's line ends at 18.68, Wednesday's close; Thursday closed at 18.30), and on 18 December Thursday's Dubai line with Friday's price. The approved mockup showed Wednesday's Qatar lines as Thursday's. *If wrong:* On such days a market shows its price with no line.
- **Fixed in src/feeds/yahoo.ts, outside this task's file list.** The wrong line enters there, and every screen reads it. *If wrong:* None.
- **Two tests that expected QNB's 36-point line on 17 December now expect none.** They pinned Yahoo's stale line. *If wrong:* None.
- **The mockup seed keeps the approved data unchanged, Wednesday's Qatar lines included.** It exists to compare screens with the mockup and never reaches the real app. *If wrong:* None.
- **note(), tag() and over() take today's Doha date as a second argument.** The page and the tests must agree on 'today', and the page's TODAY comes from the server clock. *If wrong:* None beyond one extra argument.
- **The page asks for prices every 5 minutes, replacing the Task 9 ruling of every minute.** The Worker reads each market at most every 5 minutes, so faster asking only redraws the same numbers; the page still asks at once when the Worker says more is due, when a market opens or closes, and when the tab is shown again. *If wrong:* A price can sit up to 5 minutes on screen after the Worker has it.
- **Shares not followed yet appear in search only when nothing followed matches the words typed.** The search box stays a fast local search for what Soumil already follows, and Yahoo is only asked when it would otherwise say 'Nothing matches'. *If wrong:* Typing a word that matches a followed share hides an unfollowed one with a similar name; the fix is to type more of the name.
- **Stop following takes one click with no confirm.** Following again restores the share with its full history, so nothing is lost except its star and compare slot. *If wrong:* A misclick removes the star.
- **A market with no session today shows its last close with 'closed today' on the Today panel, and its market page starts 'Closed today.' and says 'at the close on Thursday'.** The old wording 'closed all day' with no number told Soumil nothing on a holiday. *If wrong:* None found.
- **A move from an earlier day reads 'on Thursday' (or 'since Thursday' when the price is held) in place of 'today', everywhere a change is shown.** 'today' on Wednesday's move is false. *If wrong:* None found.
- **A market with today's price but no line from the free feed shows one point at the price's time, and the note under the panel names the gap ('Dubai’s line is missing from the free feed.', 'No Abu Dhabi prices before 11:00.') computed from the data instead of the fixed Abu Dhabi sentence.** The fixed sentence was wrong on any day the feed behaved differently. *If wrong:* None found.
- **num(), big() and N() in web/lib/format.ts (outside the task's file list) show a dash for a missing number instead of throwing.** A share with no previous close crashed the whole Shares table. *If wrong:* None; a dash is what the mockup used for missing figures.
- **The top and bottom movers leave out shares with no change to show.** A share with no previous close has no move to rank. *If wrong:* None found.
- **The browser checks ignore Chrome's own console lines for an expected offline request (ERR_INTERNET_DISCONNECTED) and the expected 409 when a market is full.** The page handles both and says so on screen; Chrome logs them regardless. *If wrong:* A real 409 elsewhere would also be ignored; only /api/shares is filtered.
- **The state checks open QNB by its symbol and clear the saved compare list before the follow check.** Clicking 'the first starred tile' picked a different share when the server's star order changed, and a full compare list from an earlier check blocked the compare toggle. *If wrong:* None; test-only.

## Task 11

- **src/proof.ts and test/proof.test.ts stay until the first deploy has answered /proof once.** Task 1 steps 7–8 (running the proof on Cloudflare) have not run because the Cloudflare account does not exist yet, and deleting it first would lose the only check that the free sources answer from Cloudflare; docs/running-the-app.md step 8 deletes it right after. *If wrong:* An unused route, behind the login, stays for one deploy. *Done:* on Vercel, 19 December 2026, /proof answered 200 for Qatar shares, the Qatar index, Dubai shares and the Dubai home figures (the S&P cross-check said 400 because FRED_KEY was not set yet), and it was then removed.
- **scripts/first-load.mjs adds the starting list only when nothing is followed, and only adds missing closes, never changes a saved one.** Re-running it after an outage is then safe, and corrections stay with the timed jobs, which log every changed close. *If wrong:* Re-running it does not repair a wrong saved close; the guide sends splits to stop following and follow again.
- **The plan's expected counts held for shares (244 per Qatar share, 197 to 198 per Dubai share), but the three Gulf indexes load 1 close and Dubai shows today's Friday close.** Both are what the spec states (Yahoo keeps no Gulf index history and no past Dubai Fridays; the app saves its own closes from launch day), so the script labels those rows instead of treating them as errors. *If wrong:* None found.
- **finalCloses() in src/jobs.ts and HISTORY_SQL and USUAL_SQL in src/store.ts are now exported, so the script runs the app's own rules instead of a copy.** *If wrong:* None; the existing history and rebuild tests cover both and pass.
- **First-load.mjs is verified by two real runs against an empty local database (16,505 closes for 73 symbols; the second run changed nothing), not by a unit test.** It is a one-off tool that calls Yahoo and wrangler, and the parsing it uses is already tested. *If wrong:* A fault shows at launch, in its printed table.

## Task 12

- **scripts/check-week.mjs and docs/week-check.md are written and tried on a local copy now; steps 2 to 4 (five sessions checked by eye, CPU time, two real phones) wait for the live app.** *If wrong:* None.

## Final review

- **An Abu Dhabi share could be filed as Dubai: not fixed.** Yahoo has no Abu Dhabi shares: ALDAR, FAB and ADNOCGAS answer 'Not Found' under .AE and .AD and its search returns none, so the input cannot arrive; every Dubai share Yahoo returns is a DFM listing. *If wrong:* If Yahoo adds Abu Dhabi shares under .AE they are filed under Dubai until marketOf checks Yahoo's exchange code.
- **The browser checks ignore the pretend login page's own console lines and address.** The page's content rules block the redirect to Cloudflare's login address in real use too, and Chrome logs that; only lines naming /cdn-cgi/access/login are ignored. *If wrong:* None; test-only.
- **Declined by the reviewer, whether Yahoo's live feed copies a day into a flat index close.** Stands as a week-check item: only live data can answer it, and docs/week-check.md compares every index close by eye. *If wrong:* A copied close would be saved until the week check finds it.
- **Declined by the reviewer, the real CPU time of /api/base and the Dubai import on Cloudflare.** Stands as the first thing the week check measures; the Dubai import is the largest risk to the free plan (5 to 9 ms on this PC against 10 ms). *If wrong:* Dubai property stops updating and Sources shows it overdue.
- **Declined by the reviewer, how closely the screens match the mockup.** Stands: Task 9's screenshot comparison covered it and today's screenshots of the new states were read by eye. *If wrong:* None found.
- **Declined by the reviewer, whether 'Up most' may list a share that fell when few shares rose.** Stands as the approved mockup's design; a falling share there still shows its red arrow. *If wrong:* A cosmetic oddity on a day when almost everything fell.
- **Declined by the reviewer, NYSE 2027 early closes beyond those listed and the unsure Gulf dates.** Stands: they need each exchange's own notice; docs/running-the-app.md says how to add them. *If wrong:* On an unlisted short day the app expects trading longer than the exchange.
- **Declined by the reviewer, the saved responses in test/fixtures.** Stands: they are real 17 December answers and are never edited. *If wrong:* None.
- **Declined by the reviewer, the people-only steps and keeping src/proof.ts.** Stands as already ruled in Task 11. *If wrong:* None.
- **This plan's workspace (.superpowers/sdd/2026-12-17-soumil-tracker-plan/) is kept, not deleted.** Tasks 11 and 12 are still open for the launch steps, and their briefs and this ledger are how the launch resumes. *If wrong:* A git-ignored folder stays on disk until launch.

- **Checked on the real app after the fixes: markets measured from the same earlier close now share one phrase ("the UAE closed lower than on Wednesday"), and the Wall Street line names the day too.** The first fix repeated itself on a real Friday and still said "so far" for a two-day move. *If wrong:* None found.

- **A lane needs at least two moments to count as a line; with only the closing price it shows a dot and the note says the line is missing.** On 18 December Yahoo sent Dubai only its 15:00 close, and the note read "No Dubai prices before 14:00", which is Dubai's close in Doha time. *If wrong:* None found.

- **Checked on the first real Saturday (19 December): a market measured across a missing close now reads "closed 0.32% lower than on Wednesday", or while open "is down 0.61% since Tuesday’s close"; Sources dates each price by the moment it was read, in Doha time ("19 Dec, 01:15").** The heading read "lower since Wednesday", and Sources printed Friday's date beside a time from after midnight. *If wrong:* None found.
- **The first Yahoo request after the local server starts once took longer than the 6-second limit and marked the USA "not responding"; the next answered in 0.4 seconds.** Left as is: the app retries every 5 minutes until the close is saved, and Cloudflare does not start cold the same way. *If wrong:* If it happens on Cloudflare, the Sources page shows it and the limit can be raised.

## Left for later

- One failed group of 20 marks every share in that market as not responding (src/feeds/yahoo.ts many() uses Promise.all); matters only past 20 followed shares in one market.
- While a share stays 'checking' or restated, every refresh downloads up to 5 one-year charts per market again (src/prices.ts split()); wastes Yahoo requests.
- A real rupee move over 5% is held for good, and Sources still shows the rupee row as ok (src/jobs.ts rupee()).
- hoursOf(...)[1] is used without a check in web/sheet.ts and web/views/markets.ts; only bad calendar data reaches it.
- MAIN[m] is used without a check in Today, Markets and search; only a fresh database before first-load reaches it.
- The close job does not take the refresh claim, so a cron run and a visit at the same moment can both ask Yahoo once; one close is still saved.
- With fewer than 8 shares carrying a change, one share can appear under both 'Up most' and 'Down most'.
- The countdown's 'due' hook fires on about half the boundaries; the 5-minute refresh catches the rest.

## Before handing over (19 December 2026)

Shawn: the app is for Soumil alone, so nothing internal shows on his screens.

- The Sources page, the footer ("Prices checked …, for tracking, not for placing trades") and every source name are gone. A browser check reads every screen and detail panel, in every problem state, and fails on any source name, sign-up, feed or disclaimer word.
- Price problems are worded in one place (`web/note.ts`) from a fixed list. A reason the page does not know gets the plain sentence for its state, so a new server reason can never put a source name on screen.
- Abu Dhabi's market page drops "First price we have" and the Shares card, because the day's line starts at 11:00 and Abu Dhabi shares are not followed. It shows High, Low and Previous close.
- An index with no saved history yet drops the History row instead of saying "Starts on launch day".
- India's table drops the Valuations column, which said how many valuations were behind each figure.
- While a market trades, its index line gives the time of its price ("up 0.30% at 12:31"), so a delayed price shows as delayed.
- Ruling: Sunday 20 December 2026 is an ordinary Qatar trading day. National Day fell on Friday 18, Thursday 17 traded (QNA reported its close), and no exchange notice was found. Cost if wrong: on that Sunday Qatar would show as open with no new price.
- Shawn checks source health at `/api/live` (the `sources` list), behind the same login.
- Across a missing close, the Markets panel and the share panel name the close a change runs from ("Close on Tuesday") instead of calling it the previous close. Found by comparing Abu Dhabi with the exchange's own page, whose previous close was Thursday's.

## Moving to Vercel (19 December 2026)

Shawn deploys his other sites on Vercel, so the app moved there from Cloudflare. The design is in `docs/2026-12-19-vercel-design.md`, the plan in `docs/2026-12-19-vercel-plan.md`. Where a decision above names Cloudflare, the Worker, D1 or `wrangler`, this section replaces it.

- **Turso's SQLite instead of Cloudflare's database.** The SQL stays as it was. `src/db.ts` gives the same prepare, bind and batch calls over `@libsql/client`. Tables are made by the app itself on its first request (`src/schema.ts`), recorded in a `migrations` table, so two copies starting at once do not apply them twice. *If wrong:* a schema change needs a new entry in `MIGRATIONS`, never an edit to an old one.
- **Ten daily timed jobs instead of five.** Hobby allows each job once a day, at some minute within its hour. Each market gets two runs two hours apart, each at least 20 minutes after its close, both on the same local trading day (checked by `test/jobs.test.ts` for a winter and a summer week).
- **A password of our own instead of Cloudflare Access.** One password, a signed cookie for 180 days, 20 wrong tries an hour locks it for the hour. The cookie's signature covers the password, so changing `PASSWORD` (or `SECRET`) signs every device out. Pages and fonts are now public files, as on any Vercel site. They hold no prices: every answer with data still needs the password. *If wrong:* someone can read the page's code. It shows no source on screen, but the code holds one lookup key that names Yahoo.
- **The app sets itself up.** An empty database gets its tables, the starting list and the India and Abu Dhabi figures on the first request; a year of closes follows, 6 shares a visit and the rest in the 04:00 UTC job. A share counts as missing its year until it has a close more than two weeks old, because on a trading day the first visits and the close jobs save that day's close before the year comes (found by the final review). The year only adds days and never replaces a saved close. The first visit also gets the rupee rate, because the daily job that normally saves it has not run yet; without it every rupee figure in riyals was missing. Until an index has its first price (the Gulf ones can take a day), every screen shows it by name with a dash and "No price yet." instead of failing; a launch rehearsal on an empty database found both. `scripts/first-load.mjs` is gone. Its other use, adding days missed in a long outage, is now `npm run fill-gaps`.
- **India and Abu Dhabi figures travel with the code.** The build packs `data/*.csv` into the function. The app saves them when they are for the same period as the saved ones or a later one, and differ, so a corrected file also reaches the live app with the next deploy. `npm run import:*` only checks and saves to this PC's copy. The build refuses a file the app could not read, so the deploy before it stays live; if one got through anyway, the app logs it and keeps running without those figures.
- **The build writes Vercel's output folder itself** (`.vercel/output`, Build Output API version 3): the pages, one Node 24 function, the routes with the security headers, and the jobs. `npm run dev` serves the same folder on port 4321 through `scripts/serve.ts`, over `.data/local.db`.
- **Not checkable before the first deploy:** that Vercel takes the build's own output folder with the "Other" preset, that it hands the function the original path (the app reads `__path` either way), and that Yahoo answers from Vercel's servers (`/proof` checks this). *Checked on 19 December 2026:* Yahoo answers from Vercel's Mumbai servers; /proof is gone.
- **Launch-day fault, 19 December 2026: no share reached the screens on Vercel.** Turso's server reads every statement with its own parser before SQLite runs it, and that parser cannot read an ORDER BY inside json_group_array (SQLite 3.44 syntax), so the history rebuild was refused with SQL_PARSE_ERROR after each share's year of closes was saved. The tests' SQLite ran it, so nothing here saw it. The rebuild now orders the days with a window, which gives identical output. Each visit also rebuilds any market whose history is missing while its closes are saved, because nothing else would: the year only loads for shares without closes. `npm run check:sql` now reads every statement the 411 tests send (95) with the same parser crate Turso's server is built on (`tools/sql-check`, libsql-sqlite3-parser 0.13.0); it reproduced the live error exactly, at line 7, column 68. *If wrong:* A statement only some untested path sends could still be refused; the server's error log names it.
