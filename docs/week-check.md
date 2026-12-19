# One week of checking

Before handing the app to Soumil, check five sessions of each market by eye against the exchange's own website. Nothing is scraped: a person reads each close and types it in.

## How

1. After five sessions of each market, run `node --env-file=.env scripts/check-week.mjs --live --from <the first day>` (the `.env` is described in running-the-app.md, under "Missing days"). It prints, for every index and for 3 shares per market (the first, middle and last by position), each saved close and the app's own daily change, next to empty columns.
2. Paste the output under "Results" below.
3. For each row, read the close and the daily change on the exchange's website and type them in:
   - Qatar: Qatar Stock Exchange (qe.com.qa)
   - Dubai: Dubai Financial Market (dfm.ae)
   - Abu Dhabi: Abu Dhabi Securities Exchange (adx.ae)
   - India: NSE India (nseindia.com) and BSE (bseindia.com) for the Sensex
   - USA: the S&P 500, Nasdaq and Dow Jones publishers' pages, and NYSE or Nasdaq for shares
4. In Vercel, open the project's **Usage** and note the week's function invocations and active CPU time.

## Pass

- Every close within 0.1% of the exchange's.
- Every daily change within 0.02 percentage points of the exchange's.
- No timed job missed: each market has a saved close for each of its sessions, and "Failed checks" lists nothing unexplained.
- The week uses under a quarter of the Hobby plan's monthly allowance (1 million invocations, 4 hours of active CPU).

Any miss gets a saved copy of the response that caused it in `test/fixtures/`, a test that fails on it, and a fix. Then that market's week starts again.

## Then

Open the app on a real iPhone in Safari, and on Soumil's own phone. If both work, hand it over.

## Results

Not started. The week begins after launch.
