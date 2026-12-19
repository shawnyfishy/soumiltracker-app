// Everything the Worker is given when it runs. Optional ones may be missing, and the code must cope.
interface Env {
  DB: import('./db.ts').Db;
  ASSETS?: { fetch(req: Request): Promise<Response> };
  /** Cloudflare Access team address, for example https://name.cloudflareaccess.com */
  TEAM?: string;
  /** Access application id the login token must be made for */
  AUD?: string;
  /** Email addresses allowed in, separated by commas */
  ALLOWED?: string;
  /** Free key from fred.stlouisfed.org. Without it the S&P 500 check waits. */
  FRED_KEY?: string;
  /** This PC only: skips the login. Ignored anywhere but localhost. */
  LOCAL?: string;
  /** This PC only: fixes the clock for tests. */
  FREEZE?: string;
}
