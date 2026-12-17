# Soumil's markets: design

17 December 2026. Status: approved by Shawn on 17 December 2026. The real app is not built yet.
Screens: `design/mockup/index.html`, served at http://localhost:4321. Third version, after Shawn's feedback. The first two are kept at `/v1/` and `/v2/`.

## What this is

A private web dashboard for one person. Soumil lives in Doha and asked for "a very basic, simple" way to track the UAE, Qatar, India and USA stock markets, plus UAE and India property rates. He opens it on his phone or laptop and knows within seconds how his markets did today.

**Goals**
- The first screen answers "how did my markets do today?" in a single sentence and a single picture. Everything else is one tap away for when he wants detail.
- Every number shows its source and its date.
- No monthly cost.

**Not in this version:** portfolio value, profit and loss, alerts, buying or selling, public access, other languages.

**It has failed if** it shows a wrong number without warning, hides that a number is old, needs explaining, or looks like a template.

## Approaches considered

| | Trade-off | Outcome |
|---|---|---|
| A. Licensed stock data | Most reliable, about $99 a month | Rejected: no subscriptions |
| B. Unofficial feeds only | Free, but fragile and unlicensed | Rejected |
| **B+. Free, official first** | Free. Official sources where they exist, Yahoo Finance for the gaps | **Chosen by Shawn, 17 December** |
| C. Copy an open-source app | None found covers these markets and property. The closest ones use the AGPL licence | Rejected. We use only TradingView's open chart library if our own charts fall short |

## The screens

A full app with five views. The top bar switches between them on a computer, a bottom bar on a phone. Every share and every area opens the same detail panel, which slides in from the right (from below on a phone).

1. **Today.** One sentence, then the day panel: all five markets drawn on a Doha-time axis from 06:00 to midnight. Drag through it, or press "Play the day", and the prices and the sky change with the hour. Each line has its own scale, so the percentage beside it is what to compare. Below it: starred shares, biggest moves, a countdown to the next opening or closing, a colour map of every share, clocks, a riyal converter and Dubai homes.
2. **Markets.** A wheel picks the market. Each has its index chart, open, high, low and previous close, a countdown, local time, how many shares rose or fell, and a table of its shares. India adds the Sensex; the USA adds the Nasdaq and Dow Jones.
3. **Shares.** Compare up to four shares as percentage change on one chart. Below it, one sortable table of every followed share, filtered by market or by star, in its own currency or in riyals.
4. **Property.** Dubai: a budget slider in riyals showing which home sizes and areas fit, ten years of prices, a chart of which areas rose and fell, and a table of 86 areas. India: ten cities, with how many sq ft the same budget buys in each. Abu Dhabi: yearly change only, because no free price per sq ft exists.
5. **Sources.** Where each number comes from, what it is checked against and the date of the latest figure.

**Search** opens from the button, "/" or Ctrl+K and covers shares, markets, Dubai areas and Indian cities.

**Starting list:** 65 shares (18 Qatar, 16 Dubai, 16 India, 15 USA), chosen as large companies. Soumil can change it from the search box: anything not followed yet gets a "Follow" button, up to 40 shares per market.

**Look:** the look and feel of wabi.ai, with our own layout and our own code. White pages, a light serif for headlines, glass buttons, soft springs and blur on arrival. Wabi's fonts, Kalice and Selecta, are paid, so the app uses two free ones: Literata and Schibsted Grotesk. Each market has its own colour: maroon Qatar, mauve Dubai, teal Abu Dhabi, marigold India, blue USA. Green and red always mean up and down, and always come with an arrow or a sign. Light theme only. Works from 320 px wide, with the keyboard, and with motion turned off.

## Rules for the sentence at the top

- It is built from fixed rules, never written by AI.
- An index that moved less than 0.05% is "flat". Otherwise it "closed higher" or "closed lower".
- Dubai and Abu Dhabi are combined as "the UAE" only when they moved the same way.
- A market with no session today is "closed today". Qatar trades Sunday to Thursday; the others trade Monday to Friday.
- If a market's number is late or on hold, the sentence leaves it out and its row says why.

## Where the data comes from

| Data | Source | Second check | Updates |
|---|---|---|---|
| India shares, NIFTY 50 | Yahoo Finance | None yet | About 15 min behind, close saved daily |
| Qatar shares, QE Index | Yahoo Finance | None yet | Same |
| Dubai shares and index | Dubai Financial Market's own feed, once signed up. Yahoo until then | The other of the two | Same |
| Abu Dhabi index | Yahoo Finance | The exchange's own feed | Same |
| Abu Dhabi shares | The exchange's free plan, 100 requests a month | None | Daily close |
| USA shares, S&P 500 | Yahoo Finance | S&P 500 close: St. Louis Fed (FRED), next day | Same |
| Exchange rates | Riyal and dirham: their official fixed rates, 3.64 and 3.6725 to the dollar. Rupee: Yahoo Finance | Rupee held if it moves more than 5% in a day | Daily |
| Dubai property | Data Dubai, from Dubai Land Department records, CC BY 4.0 | Yearly sales count against the government's published total, within 3% | Weekly |
| India property | National Housing Bank RESIDEX | None needed, official | Every 3 months |
| Abu Dhabi property | Abu Dhabi Real Estate Centre report | None needed, official | Every 6 months |

Property for India and Abu Dhabi is loaded by hand: download the official file, run one import command. That is about six small updates a year. It avoids automating against government sites that publish no open feed for it.

## Accuracy rules

1. **Work out daily change ourselves.** Use our saved previous close, at the source's full precision. On 17 December, Yahoo's own "previous close" was wrong for all 8 Qatar shares tested, and for the NIFTY, Sensex and QE indexes. The daily closing prices were right.
2. **Save every close from launch day.** Yahoo has no Friday prices for Dubai and no history for the Gulf indexes. It also copies the previous price into some days, including real sessions such as 13 December in Qatar; those days are dropped. Gaps stay gaps and are labelled, and a change that spans one says "since Thursday".
3. **Check before showing.** Symbol, currency and session date must match. The feed's last close must agree with ours within 0.1%.
4. **Hold strange jumps.** More than 16% in the Gulf, 21% in India or 30% in the USA keeps the old value, marked "checking", until a second reading agrees. Share splits are handled by reloading that share's history.
5. **Two sources disagree by more than 0.1%:** keep the last confirmed value and say so.
6. **Never estimate.** No filled gaps, no averages standing in for missing days.
7. **Never compare single months of Dubai property.** Sales keep being registered for months after they happen, so the newest months are always incomplete. Yearly change compares two full 12-month periods. On 17 December, November against November showed 3.9% down, while 12 months against the 12 before showed about 3% up. The first two mockups showed the wrong one.
8. **Holidays come from each exchange's own calendar**, loaded once a year and corrected by hand. Until then "opens Sunday" can be wrong, for example around Qatar's National Day.

## What the user sees when something goes wrong

| Situation | On screen |
|---|---|
| Feed down | Last good price, its date, "Yahoo Finance is not responding" |
| Number on hold | Last confirmed price and "checking" |
| Market holiday | "Closed today", previous close |
| Prices missing for part of a day | The line starts where the data starts, with a note. On 17 December the Abu Dhabi index had none before 11:00 |
| Property overdue | Last figures with their period, plus the overdue note in Sources |

## How it runs

- **Hosting:** Cloudflare's free plan. It allows 5 timed jobs, 50 outside requests and 10 ms of processor time per run, and a 500 MB database. Vercel's free plan runs a job only once a day.
- **Timed jobs (all 5 used):** after the India close, the Qatar close, the UAE close and the US close, plus a daily check of rates, FRED and the Dubai property file. Each job runs a second time later to catch a late or failed reading, and running twice never saves a price twice.
- **Live prices:** fetched by the server when the page is open, at most every 5 minutes. The browser never contacts Yahoo.
- **Limit:** 40 saved shares per market, which keeps each job inside the free allowance.
- **Login:** Cloudflare Access, free for small teams. Soumil enters his email and a one-time code. Nobody else gets in. Setting it up asks for payment details but does not charge.
- **Code:** TypeScript, one small server and a light front end with no heavy framework. Each data source sits in its own file, so a broken one can be replaced alone.
- **Stored:** shares list, daily closes, latest quotes, property prices, starred shares, and a log of every check.

## Testing

- Saved copies of the real 17 December responses become permanent tests, including the wrong Qatar previous closes and the missing Dubai Fridays.
- Every accuracy rule and every sentence rule has its own test.
- Before launch: one full week of saved closes compared with the exchanges' own websites.

## Build order

1. **Proof test.** Confirm that Yahoo answers requests from Cloudflare, that a job fits the free limits, and that the login works. If Yahoo refuses, stop and choose another free host before building more.
2. Data collection, checks and storage.
3. The real front end, from the approved screens.
4. Property imports.
5. Official UAE feeds, once the sign-ups are approved.
6. One week of checking, then hand over to Soumil.

## Known limits

- Yahoo's data is meant for personal use. The site must stay private to Soumil and can't be sold or made public.
- Yahoo can change or block its feed without notice. Someone has to repair it when that happens.
- Prices are for tracking, not for placing trades.
- India and Dubai property measure floor area differently, so the page tells him not to compare them directly.

## Needed from people

| Who | What |
|---|---|
| Soumil | The shares and cities he cares about most |
| After the Abu Dhabi sign-up | Find out whether one request returns many shares or only one. If only one, the free plan covers about 4 Abu Dhabi shares a day |
| Soumil or Shawn | Free sign-ups: Dubai Financial Market, Abu Dhabi Securities Exchange, Cloudflare. Confirm that the two exchanges allow a private dashboard |
| Shawn | Agree with Soumil who repairs feeds and loads the six property updates a year |

Until the Abu Dhabi sign-up is approved, that tab shows the index and says the shares are waiting.

## Changed after approval

On 17 December, testing the real services for the build plan changed five details above: the database size, the payment details at login setup, the fixed riyal and dirham rates, the copied days in Yahoo's history, and how shares are added. The screens did not change.

## Calls made without asking

Easy to change: the colour of each market, the name "soumil" and its half-sun mark, the 65 starting shares, the budget slider's range (QAR 200,000 to 20 million), the hand-loaded property updates, and Cloudflare as the host.
