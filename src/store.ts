import type { Db } from './db.ts';
import type { Close, State } from './rules.ts';
import type { Instrument, Market } from './types.ts';

// Every database call lives here. Lists travel as one JSON value, so a job saves 40 shares in one call.

export const MOST_PER_MARKET = 40;

export type QuoteRow = {
  symbol: string; session: string; price: number;
  first: number | null; high: number | null; low: number | null; volume: number | null;
  points: [number, number][]; asOf: number; fetchedAt: number;
  state: State; reason: string;
  held: { price: number; at: number } | null;
};
export type Check = { at: number; job: string; source: string; ok: boolean; detail: string };
export type Rate = { currency: string; date: string; rate: number };

const SHARE = 'symbol, code, name, full_name AS fullName, market, currency, kind, position';

export async function followed(db: Db, m?: Market): Promise<Instrument[]> {
  const q = db.prepare(`SELECT ${SHARE} FROM shares WHERE ?1 IS NULL OR market = ?1 ORDER BY market, kind DESC, position, symbol`);
  return (await q.bind(m ?? null).all<Instrument>()).results;
}

export async function follow(db: Db, i: Instrument): Promise<'added' | 'already' | 'full'> {
  // Counting and adding in one statement, so two visitors cannot both take the last place.
  const [had, added] = await db.batch([
    db.prepare('SELECT 1 FROM shares WHERE symbol = ?1').bind(i.symbol),
    db.prepare(`
      INSERT INTO shares (symbol, code, name, full_name, market, currency, kind, position)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, (SELECT coalesce(max(position) + 1, 0) FROM shares WHERE market = ?5 AND kind = ?7)
      WHERE ?7 = 'index' OR (SELECT count(*) FROM shares WHERE market = ?5 AND kind = 'share') < ${MOST_PER_MARKET}
      ON CONFLICT (symbol) DO NOTHING`)
      .bind(i.symbol, i.code, i.name, i.fullName, i.market, i.currency, i.kind),
  ]);
  return had.results.length ? 'already' : added.meta.changes ? 'added' : 'full';
}

export async function unfollow(db: Db, symbol: string): Promise<void> {
  await db.batch(['shares', 'stars', 'quotes'].map(t => db.prepare(`DELETE FROM ${t} WHERE symbol = ?1`).bind(symbol)));
}

/** Saves closes and returns how many rows changed. A close that replaces a different one is written to the log. */
export async function saveCloses(db: Db, rows: (Close & { symbol: string; source: string })[]): Promise<number> {
  if (!rows.length) return 0;
  const json = JSON.stringify(rows);
  const [, saved] = await db.batch([
    // With max(), SQLite takes the other columns from the newest changed row.
    db.prepare(`
      INSERT INTO checks (job, source, ok, detail)
      SELECT 'closes', source, 1,
        symbol || ': the close for ' || date || ' changed from ' || old || ' to ' || new ||
        CASE n WHEN 1 THEN '' WHEN 2 THEN ', and 1 older close changed too' ELSE ', and ' || (n - 1) || ' older closes changed too' END
      FROM (
        SELECT c.symbol, max(c.date) AS date, count(*) AS n, j.value ->> 'source' AS source,
          format('%.10g', c.close) AS old, format('%.10g', j.value ->> 'close') AS new
        FROM json_each(?1) j JOIN closes c ON c.symbol = j.value ->> 'symbol' AND c.date = j.value ->> 'date'
        WHERE c.close <> j.value ->> 'close' GROUP BY c.symbol
      )`).bind(json),
    db.prepare(`
      INSERT INTO closes (symbol, date, close, volume, source)
      SELECT value ->> 'symbol', value ->> 'date', value ->> 'close', value ->> 'volume', value ->> 'source' FROM json_each(?1) WHERE true
      ON CONFLICT (symbol, date) DO UPDATE SET
        close = excluded.close, volume = coalesce(excluded.volume, volume), source = excluded.source
      WHERE close <> excluded.close OR coalesce(excluded.volume, volume) IS NOT volume`).bind(json),
  ]);
  return saved.meta.changes;
}

export async function saveQuotes(db: Db, rows: QuoteRow[]): Promise<void> {
  if (!rows.length) return;
  await db.prepare(`
    INSERT OR REPLACE INTO quotes (symbol, session, price, first, high, low, volume, points, as_of, fetched_at, state, reason, held)
    SELECT value ->> 'symbol', value ->> 'session', value ->> 'price', value ->> 'first', value ->> 'high', value ->> 'low', value ->> 'volume',
      value -> 'points', value ->> 'asOf', value ->> 'fetchedAt', value ->> 'state', value ->> 'reason', value ->> 'held'
    FROM json_each(?1)`).bind(JSON.stringify(rows)).run();
}

/** `points` stays as text, because the server only passes it on. `last` is the saved close before the price's own session. */
export type Quote = Omit<QuoteRow, 'points'> & { points: string; last: { date: string; close: number } | null };
export async function quotes(db: Db): Promise<Quote[]> {
  const { results } = await db.prepare(`
    SELECT q.symbol, q.session, q.price, q.first, q.high, q.low, q.volume, q.points, q.as_of AS asOf, q.fetched_at AS fetchedAt,
      q.state, q.reason, q.held, c.date AS lastDate, c.close AS lastClose
    FROM quotes q LEFT JOIN closes c
      ON c.symbol = q.symbol AND c.date = (SELECT max(date) FROM closes WHERE symbol = q.symbol AND date < q.session)
    ORDER BY q.symbol`).all<any>();
  return results.map(({ lastDate, lastClose, ...r }) =>
    ({ ...r, held: r.held && JSON.parse(r.held), last: lastDate && { date: lastDate, close: lastClose } }));
}

export type Condition = { session: string; state: State; reason: string; held: { price: number; at: number } | null };
/** The state of each price, without its line through the day. */
export async function conditions(db: Db, symbols: string[]): Promise<Map<string, Condition>> {
  const { results } = await db.prepare('SELECT symbol, session, state, reason, held FROM quotes WHERE symbol IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(symbols)).all<any>();
  return new Map(results.map(({ symbol, ...r }) => [symbol, { ...r, held: r.held && JSON.parse(r.held) }]));
}

export type Mark = {
  symbol: string; state: State; reason: string; held: Condition['held']; at: number;
  /** Shown only when there is no price on screen yet. */
  last: { date: string; close: number; at: number } | null;
};
/** Changes what we say about a price and leaves the price on screen as it was. */
export async function mark(db: Db, rows: Mark[]): Promise<void> {
  if (!rows.length) return;
  await db.prepare(`
    INSERT INTO quotes (symbol, session, price, points, as_of, fetched_at, state, reason, held)
    SELECT value ->> 'symbol', coalesce(value ->> '$.last.date', ''), coalesce(value ->> '$.last.close', 0), '[]',
      coalesce(value ->> '$.last.at', 0), value ->> 'at', value ->> 'state', value ->> 'reason', value ->> 'held'
    FROM json_each(?1)
    WHERE value ->> '$.last.close' IS NOT NULL OR value ->> 'symbol' IN (SELECT symbol FROM quotes)
    ON CONFLICT (symbol) DO UPDATE SET
      state = excluded.state, reason = excluded.reason, held = excluded.held, fetched_at = excluded.fetched_at`)
    .bind(JSON.stringify(rows)).run();
}

/** The newest `n` closes before `date` for each symbol, oldest first. A symbol with none gets an empty list. */
export async function closesBefore(db: Db, symbols: string[], date: string, n: number): Promise<Map<string, Close[]>> {
  const out = new Map<string, Close[]>(symbols.map(s => [s, []]));
  if (!symbols.length) return out;
  const { results } = await db.prepare(`
    SELECT c.symbol, c.date, c.close, c.volume FROM json_each(?1) j JOIN closes c ON c.symbol = j.value
      AND c.date IN (SELECT date FROM closes WHERE symbol = j.value AND date < ?2 ORDER BY date DESC LIMIT ?3)
    ORDER BY c.symbol, c.date`).bind(JSON.stringify(symbols), date, n).all<Close & { symbol: string }>();
  for (const { symbol, ...c } of results) out.get(symbol)!.push(c);
  return out;
}

export async function setStars(db: Db, symbols: string[]): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM stars'),
    db.prepare(`
      INSERT OR IGNORE INTO stars (symbol, position)
      SELECT value, key FROM json_each(?1) WHERE value IN (SELECT symbol FROM shares) ORDER BY key`).bind(JSON.stringify(symbols)),
  ]);
}
export async function stars(db: Db): Promise<string[]> {
  return (await db.prepare('SELECT symbol FROM stars ORDER BY position').all<{ symbol: string }>()).results.map(r => r.symbol);
}

export async function saveRates(db: Db, rows: Rate[]): Promise<void> {
  await db.prepare(`
    INSERT OR REPLACE INTO rates (currency, date, rate)
    SELECT value ->> 'currency', value ->> 'date', value ->> 'rate' FROM json_each(?1)`).bind(JSON.stringify(rows)).run();
}
/** The newest rate of each currency, in riyals for one unit. */
export async function rates(db: Db): Promise<Record<string, { date: string; rate: number }>> {
  const { results } = await db.prepare('SELECT currency, max(date) AS date, rate FROM rates GROUP BY currency').all<Rate>();
  return Object.fromEntries(results.map(({ currency, date, rate }) => [currency, { date, rate }]));
}

export async function log(db: Db, job: string, source: string, ok: boolean, detail: string, at = Date.now()): Promise<void> {
  await db.prepare('INSERT INTO checks (at, job, source, ok, detail) VALUES (?1, ?2, ?3, ?4, ?5)').bind(at, job, source, ok ? 1 : 0, detail).run();
}
/** The newest log lines first. */
export async function checks(db: Db, n: number): Promise<Check[]> {
  const { results } = await db.prepare('SELECT at, job, source, ok, detail FROM checks ORDER BY id DESC LIMIT ?1').bind(n).all<any>();
  return results.map(r => ({ ...r, ok: !!r.ok }));
}

/** The last log line of each job and source asked for. */
export async function newestChecks(db: Db, pairs: [job: string, source: string][]): Promise<Check[]> {
  const { results } = await db.prepare(`
    SELECT c.at, c.job, c.source, c.ok, c.detail FROM json_each(?1) j
    JOIN checks c ON c.id = (SELECT max(id) FROM checks WHERE job = j.value ->> 0 AND source = j.value ->> 1)`)
    .bind(JSON.stringify(pairs)).all<any>();
  return results.map(r => ({ ...r, ok: !!r.ok }));
}

/** True for exactly one caller every `everyMs`. The database decides, so it holds across phones, laptops and jobs. */
export async function claim(db: Db, key: string, everyMs: number, now: number): Promise<boolean> {
  const { meta } = await db.prepare(`
    INSERT INTO claims (key, at) VALUES (?1, ?2)
    ON CONFLICT (key) DO UPDATE SET at = excluded.at WHERE claims.at <= excluded.at - ?3`).bind(key, now, everyMs).run();
  return meta.changes > 0;
}

/** When each claim starting with `prefix` was last given. */
export async function claimed(db: Db, prefix: string): Promise<Map<string, number>> {
  const { results } = await db.prepare("SELECT key, at FROM claims WHERE key LIKE ?1 || '%'").bind(prefix).all<{ key: string; at: number }>();
  return new Map(results.map(r => [r.key.slice(prefix.length), r.at]));
}

/** The newest saved close of each market's main index, or null before the first one. Markets we do not follow are absent. */
export async function closedThrough(db: Db): Promise<Partial<Record<Market, string | null>>> {
  const { results } = await db.prepare(`
    SELECT market, (SELECT max(date) FROM closes WHERE symbol = s.symbol) AS date FROM shares s WHERE kind = 'index' AND position = 0`).all<any>();
  return Object.fromEntries(results.map(r => [r.market, r.date]));
}

/** Writes 13 months of closes and the usual daily volume for a market as ready-made text, so the server never reads the rows. */
export async function rebuild(db: Db, m: Market): Promise<void> {
  await db.batch([db.prepare(HISTORY_SQL).bind(m), db.prepare(USUAL_SQL).bind(m)]);
}
/**
 * Kept as text so scripts/first-load.mjs runs the same statements, with ?1 as the market. The days are put in order
 * by a window, not by an ORDER BY inside json_group_array: Turso's server cannot read that form and refuses the
 * statement, though the SQLite on this PC runs it (`npm run check:sql` reads every statement as Turso does).
 */
export const HISTORY_SQL = `
    INSERT OR REPLACE INTO blobs (key, body)
    WITH rows AS (
      SELECT c.symbol, c.date, c.close FROM closes c JOIN shares s ON s.symbol = c.symbol WHERE s.market = ?1
    ), lines AS (
      SELECT symbol, row_number() OVER w AS k,
        json_group_array(json_array(date, close)) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS line
      FROM rows WHERE date >= (SELECT date(max(date), '-13 months') FROM rows)
      WINDOW w AS (PARTITION BY symbol ORDER BY date)
    )
    SELECT 'history:' || ?1, json_group_object(symbol, json(line)) FROM lines WHERE k = 1`;
// A usual day is the average of the 63 sessions before the newest, about three months, as the approved screens had it.
export const USUAL_SQL = `
    INSERT OR REPLACE INTO blobs (key, body)
    SELECT 'usual:' || ?1, json_group_object(symbol, volume) FROM (
      SELECT symbol, CAST(round(avg(volume)) AS INTEGER) AS volume FROM (
        SELECT c.symbol, c.volume, row_number() OVER (PARTITION BY c.symbol ORDER BY c.date DESC) AS k
        FROM closes c JOIN shares s ON s.symbol = c.symbol WHERE s.market = ?1
      ) WHERE k BETWEEN 2 AND 64 AND volume > 0 GROUP BY symbol
    )`;

export async function putBlob(db: Db, key: string, body: string): Promise<void> {
  await db.prepare('INSERT OR REPLACE INTO blobs (key, body) VALUES (?1, ?2)').bind(key, body).run();
}
export async function blob(db: Db, key: string): Promise<string | null> {
  return db.prepare('SELECT body FROM blobs WHERE key = ?1').bind(key).first<string>('body');
}

/**
 * Another source says the close for `date` is different. It goes, so nothing is worked out from it,
 * and if it is the price on screen, the close before it is shown instead.
 */
export async function dispute(db: Db, symbol: string, date: string, reason: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM closes WHERE symbol = ?1 AND date = ?2').bind(symbol, date),
    db.prepare(`
      UPDATE quotes SET state = 'checking', reason = ?3, held = NULL WHERE symbol = ?1 AND session = ?2`).bind(symbol, date, reason),
    db.prepare(`
      UPDATE quotes SET points = '[]', first = NULL, high = NULL, low = NULL, volume = NULL,
        (session, price) = (SELECT date, close FROM closes WHERE symbol = ?1 AND date < ?2 ORDER BY date DESC LIMIT 1)
      WHERE symbol = ?1 AND session = ?2 AND EXISTS (SELECT 1 FROM closes WHERE symbol = ?1 AND date < ?2)`).bind(symbol, date),
  ]);
}

/** Forgets log lines older than `before`. */
export async function prune(db: Db, before: number): Promise<void> {
  await db.prepare('DELETE FROM checks WHERE at < ?1').bind(before).run();
}

/** Several ready-made texts at once. A key with nothing saved is absent. */
export async function texts(db: Db, prefix: string): Promise<Map<string, string>> {
  const { results } = await db.prepare("SELECT key, body FROM blobs WHERE key LIKE ?1 || ':%' ORDER BY key").bind(prefix).all<{ key: string; body: string }>();
  return new Map(results.map(r => [r.key.slice(prefix.length + 1), r.body]));
}
/** The last period covered by each set of property figures, without reading the figures. */
export async function periods(db: Db): Promise<Map<string, string>> {
  const { results } = await db.prepare("SELECT key, body ->> '$.through' AS through FROM blobs WHERE key LIKE 'property:%'").all<{ key: string; through: string | null }>();
  return new Map(results.filter(r => r.through).map(r => [r.key.slice(9), r.through!]));
}

/** Adds the starting list, only when nothing at all is followed, so a share Soumil removed never comes back. */
export async function addStartingList(db: Db, list: Instrument[]): Promise<void> {
  await db.prepare(`
    INSERT INTO shares (symbol, code, name, full_name, market, currency, kind, position)
    SELECT value ->> 'symbol', value ->> 'code', value ->> 'name', value ->> 'fullName', value ->> 'market', value ->> 'currency', value ->> 'kind', value ->> 'position'
    FROM json_each(?1) WHERE NOT EXISTS (SELECT 1 FROM shares)
    ON CONFLICT (symbol) DO NOTHING`).bind(JSON.stringify(list)).run();
}

/**
 * Saves figures under `key` unless the saved ones reach further, by their `through` date. Figures for the same
 * period replace the saved ones when they differ, so a corrected CSV reaches the app with the next deploy.
 */
export async function saveNewer(db: Db, key: string, body: string): Promise<void> {
  await db.prepare(`
    INSERT INTO blobs (key, body) VALUES (?1, ?2)
    ON CONFLICT (key) DO UPDATE SET body = excluded.body, at = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE coalesce(blobs.body ->> '$.through', '') <= (excluded.body ->> '$.through') AND blobs.body IS NOT excluded.body`).bind(key, body).run();
}

/**
 * Followed shares and indexes with no close saved before `before` (a date), and when their history was last
 * asked for. A share that has only the closes of its first few days counts: those come from the timed jobs and
 * the visits, not from a year of history.
 */
/** Markets that have closes but no history for the screens: the closes were saved and the rebuild after them failed. */
export async function marketsWithoutHistory(db: Db): Promise<Market[]> {
  const { results } = await db.prepare(`
    SELECT DISTINCT s.market FROM shares s
    WHERE NOT EXISTS (SELECT 1 FROM blobs WHERE key = 'history:' || s.market)
      AND EXISTS (SELECT 1 FROM closes WHERE symbol = s.symbol) ORDER BY s.market`).all<{ market: Market }>();
  return results.map(r => r.market);
}

export async function missingHistory(db: Db, before: string): Promise<(Instrument & { tried: number | null })[]> {
  const { results } = await db.prepare(`
    SELECT ${SHARE}, c.at AS tried FROM shares s LEFT JOIN claims c ON c.key = 'history:' || s.symbol
    WHERE NOT EXISTS (SELECT 1 FROM closes WHERE symbol = s.symbol AND date < ?1) ORDER BY kind, market, position, symbol`)
    .bind(before).all<Instrument & { tried: number | null }>();
  return results;
}

/** Adds the closes not saved yet and returns how many. A close already saved, and checked, is never changed. */
export async function addCloses(db: Db, symbol: string, rows: Close[], source: string): Promise<number> {
  if (!rows.length) return 0;
  const { meta } = await db.prepare(`
    INSERT INTO closes (symbol, date, close, volume, source)
    SELECT ?1, value ->> 'date', value ->> 'close', value ->> 'volume', ?2 FROM json_each(?3) WHERE true
    ON CONFLICT (symbol, date) DO NOTHING`).bind(symbol, source, JSON.stringify(rows)).run();
  return meta.changes;
}

/** Moves a claim's time, so it can be given again earlier than usual. */
export async function claimAt(db: Db, key: string, at: number): Promise<void> {
  await db.prepare('UPDATE claims SET at = ?2 WHERE key = ?1').bind(key, at).run();
}
