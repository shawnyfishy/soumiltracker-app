import { createClient } from '@libsql/client';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureTables, fromClient, type Db, type Stmt } from '../src/db.ts';

const TABLES = ['shares', 'closes', 'quotes', 'rates', 'stars', 'checks', 'blobs', 'claims', 'wrong_tries'];
let shared: Db | undefined;

/** An empty database with the real tables: a SQLite file of this test file's own, emptied before each test. */
export async function emptyDb(): Promise<Db> {
  const db = shared ??= fromClient(createClient({ url: 'file:' + join(mkdtempSync(join(tmpdir(), 'soumil-test-')), 'test.db') }));
  await ensureTables(db);
  await db.batch(TABLES.map(t => db.prepare(`DELETE FROM ${t}`)));
  return db;
}

/** Counts trips to the database: a batch is one. */
export function counted(db: Db): { db: Db; calls: () => number } {
  let n = 0;
  const wrap = (s: Stmt): Stmt => new Proxy(s, {
    get(target, key) {
      if (key === 'real') return target;
      const v = (target as any)[key];
      if (key === 'bind') return (...a: unknown[]) => wrap(target.bind(...a));
      if (['run', 'all', 'first'].includes(String(key))) return (...a: unknown[]) => { n++; return v.apply(target, a); };
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
  return {
    calls: () => n,
    db: new Proxy(db, {
      get(target, key) {
        if (key === 'prepare') return (q: string) => wrap(target.prepare(q));
        if (key === 'batch') return (list: any[]) => { n++; return target.batch(list.map(s => s.real ?? s)); };
        const v = (target as any)[key];
        return typeof v === 'function' ? v.bind(target) : v;
      },
    }),
  };
}
