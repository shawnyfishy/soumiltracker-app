import { applyD1Migrations, env } from 'cloudflare:test';

const TABLES = ['shares', 'closes', 'quotes', 'rates', 'stars', 'checks', 'blobs', 'claims'];

/** An empty database with the real tables. */
export async function emptyDb(): Promise<D1Database> {
  const { DB, MIGRATIONS } = env as unknown as { DB: D1Database; MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };
  await applyD1Migrations(DB, MIGRATIONS);
  await DB.batch(TABLES.map(t => DB.prepare(`DELETE FROM ${t}`)));
  return DB;
}

/** Counts trips to the database the way Cloudflare's free plan does: a batch is one. */
export function counted(db: D1Database): { db: D1Database; calls: () => number } {
  let n = 0;
  const wrap = (s: D1PreparedStatement): D1PreparedStatement => new Proxy(s, {
    get(target, key) {
      if (key === 'real') return target;
      const v = (target as any)[key];
      if (key === 'bind') return (...a: unknown[]) => wrap(target.bind(...a));
      if (['run', 'all', 'first', 'raw'].includes(String(key))) return (...a: unknown[]) => { n++; return v.apply(target, a); };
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
