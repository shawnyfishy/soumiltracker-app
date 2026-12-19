// The tables, one migration at a time. The app applies any it has not applied yet, the first time it runs.
// Never edit one that has gone live: add the next.

export const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: '0001_start',
    sql: `
-- Times are UTC milliseconds. Dates are the exchange's own local date, YYYY-MM-DD.

CREATE TABLE shares (
  symbol    TEXT PRIMARY KEY,
  code      TEXT NOT NULL,
  name      TEXT NOT NULL,
  full_name TEXT NOT NULL,
  market    TEXT NOT NULL,
  currency  TEXT NOT NULL,
  kind      TEXT NOT NULL,
  position  INTEGER NOT NULL
) WITHOUT ROWID;

-- Closes stay when a share is no longer followed.
CREATE TABLE closes (
  symbol TEXT NOT NULL,
  date   TEXT NOT NULL,
  close  REAL NOT NULL,
  volume INTEGER,
  source TEXT NOT NULL,
  PRIMARY KEY (symbol, date)
) WITHOUT ROWID;

-- The newest price of each share, and whether it may be shown.
CREATE TABLE quotes (
  symbol     TEXT PRIMARY KEY,
  session    TEXT NOT NULL,
  price      REAL NOT NULL,
  first      REAL,
  high       REAL,
  low        REAL,
  volume     INTEGER,
  points     TEXT NOT NULL,
  as_of      INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL,
  state      TEXT NOT NULL,
  reason     TEXT NOT NULL,
  held       TEXT
) WITHOUT ROWID;

-- Riyals for one unit of the currency.
CREATE TABLE rates (
  currency TEXT NOT NULL,
  date     TEXT NOT NULL,
  rate     REAL NOT NULL,
  PRIMARY KEY (currency, date)
) WITHOUT ROWID;

CREATE TABLE stars (
  symbol   TEXT PRIMARY KEY,
  position INTEGER NOT NULL
) WITHOUT ROWID;

-- One row for every check a job makes.
CREATE TABLE checks (
  id     INTEGER PRIMARY KEY,
  at     INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  job    TEXT NOT NULL,
  source TEXT NOT NULL,
  ok     INTEGER NOT NULL,
  detail TEXT NOT NULL
);
CREATE INDEX newest_checks ON checks (job, source, id);

-- Ready-made text: price history per market and the property figures.
CREATE TABLE blobs (
  key  TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  at   INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
);

-- Lets only one of several simultaneous visitors refresh the prices.
CREATE TABLE claims (
  key TEXT PRIMARY KEY,
  at  INTEGER NOT NULL
) WITHOUT ROWID;
`,
  },
  {
    name: '0002_wrong_tries',
    sql: `
-- Each wrong password, so 20 in an hour can lock the password for the rest of that hour.
CREATE TABLE wrong_tries (
  at INTEGER NOT NULL
);
`,
  },
];
