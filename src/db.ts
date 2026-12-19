import type { Client, InValue } from '@libsql/client';
import { MIGRATIONS } from './schema.ts';

// The database is Turso's SQLite. The rest of the app was written with prepared statements and batches, so this gives
// the same few calls: prepare, bind, run, all, first and batch. A batch is one trip and one transaction.

export type Result<T = Record<string, unknown>> = { results: T[]; meta: { changes: number } };
export interface Stmt {
  bind(...args: unknown[]): Stmt;
  run(): Promise<Result>;
  all<T = Record<string, unknown>>(): Promise<Result<T>>;
  /** The first row, or one column of it, or null when there is no row. */
  first<T = any>(column?: string): Promise<T | null>;
}
export interface Db {
  prepare(sql: string): Stmt;
  batch(list: Stmt[]): Promise<Result[]>;
}

type Answer = { columns: string[]; rows: ArrayLike<unknown>[]; rowsAffected: number };
const answer = <T>({ columns, rows, rowsAffected }: Answer): Result<T> => ({
  results: rows.map(r => Object.fromEntries(columns.map((c, i) => [c, r[i]])) as T),
  meta: { changes: rowsAffected },
});

class Statement implements Stmt {
  readonly client: Client;
  readonly sql: string;
  readonly args: InValue[];
  constructor(client: Client, sql: string, args: InValue[] = []) {
    this.client = client;
    this.sql = sql;
    this.args = args;
  }
  bind(...args: unknown[]): Stmt {
    return new Statement(this.client, this.sql, args as InValue[]);
  }
  async run(): Promise<Result> {
    return this.all();
  }
  async all<T>(): Promise<Result<T>> {
    return answer<T>(await this.client.execute({ sql: this.sql, args: this.args }));
  }
  async first<T>(column?: string): Promise<T | null> {
    const row = (await this.all<Record<string, unknown>>()).results[0];
    if (!row) return null;
    return (column === undefined ? row : row[column] ?? null) as T;
  }
}

class Database implements Db {
  readonly client: Client;
  constructor(client: Client) {
    this.client = client;
  }
  prepare(sql: string): Stmt {
    return new Statement(this.client, sql);
  }
  async batch(list: Stmt[]): Promise<Result[]> {
    const done = await this.client.batch(list.map(s => ({ sql: (s as Statement).sql, args: (s as Statement).args })), 'write');
    return done.map(a => answer(a));
  }
}

export const fromClient = (client: Client): Db => new Database(client);

const made = new WeakMap<Db, Promise<void>>();

/**
 * Applies the migrations this database has not had yet, once per copy of the app. Each goes in one transaction
 * that first records its name, so two copies starting together cannot apply one twice: the second one's
 * transaction fails on the name and changes nothing.
 */
export function ensureTables(db: Db): Promise<void> {
  if (!made.has(db)) made.set(db, migrate(db).catch(e => { made.delete(db); throw e; }));
  return made.get(db)!;
}

async function migrate(db: Db): Promise<void> {
  await db.prepare('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, at INTEGER NOT NULL)').run();
  const done = new Set((await db.prepare('SELECT name FROM migrations').all<{ name: string }>()).results.map(r => r.name));
  for (const { name, sql } of MIGRATIONS) {
    if (done.has(name)) continue;
    const steps = sql.split(/;\s*(?:\n|$)/).map(s => s.trim()).filter(s => s.replace(/--.*$/gm, '').trim());
    try {
      await db.batch([db.prepare('INSERT INTO migrations (name, at) VALUES (?1, ?2)').bind(name, Date.now()), ...steps.map(s => db.prepare(s))]);
    } catch (e) {
      const now = await db.prepare('SELECT 1 FROM migrations WHERE name = ?1').bind(name).first();
      if (!now) throw e;
    }
  }
}
