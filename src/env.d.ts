// What the app is given when it runs: Vercel's environment variables, or this PC's .env file. Optional ones may
// be missing, and the code must cope.
interface Env {
  DB: import('./db.ts').Db;
  /** Cloudflare only, until the Vercel entry replaces src/index.ts. */
  ASSETS?: { fetch(req: Request): Promise<Response> };
  /** The one password, at least 12 characters. Without it nothing opens. */
  PASSWORD?: string;
  /** Signs the login cookie, at least 32 random characters. Changing it signs every device out. */
  SECRET?: string;
  /** Vercel sends it with each timed job. At least 16 characters; without it no job runs. */
  CRON_SECRET?: string;
  /** Free key from fred.stlouisfed.org. Without it the S&P 500 check waits. */
  FRED_KEY?: string;
  /** This PC only: skips the password. Ignored anywhere but localhost. */
  LOCAL?: string;
  /** This PC only: fixes the clock for tests. */
  FREEZE?: string;
}
