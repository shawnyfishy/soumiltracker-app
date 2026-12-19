import { createClient } from '@libsql/client';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { ensureTables, fromClient, type Db } from '../src/db.ts';
import { MIGRATIONS } from '../src/schema.ts';

let db: Db;
beforeEach(() => {
  db = fromClient(createClient({ url: 'file:' + join(mkdtempSync(join(tmpdir(), 'soumil-db-')), 'a.db') }));
});

test('rows come back as plain objects, numbers as numbers', async () => {
  await ensureTables(db);
  await db.prepare('INSERT INTO claims (key, at) VALUES (?1, ?2)').bind('k', 5).run();
  const { results } = await db.prepare('SELECT key, at FROM claims').all<{ key: string; at: number }>();
  expect(results).toEqual([{ key: 'k', at: 5 }]);
  expect(Object.getPrototypeOf(results[0])).toBe(Object.prototype);
});

test('first gives one column, or null when there is no row', async () => {
  await ensureTables(db);
  await db.prepare("INSERT INTO blobs (key, body) VALUES ('a', 'x')").run();
  expect(await db.prepare('SELECT body FROM blobs WHERE key = ?1').bind('a').first<string>('body')).toBe('x');
  expect(await db.prepare('SELECT body FROM blobs WHERE key = ?1').bind('b').first<string>('body')).toBeNull();
  expect(await db.prepare('SELECT key, body FROM blobs').first()).toEqual({ key: 'a', body: 'x' });
});

test('run counts the rows it changed', async () => {
  await ensureTables(db);
  const ins = db.prepare('INSERT INTO claims (key, at) VALUES (?1, 1) ON CONFLICT (key) DO NOTHING');
  expect((await ins.bind('a').run()).meta.changes).toBe(1);
  expect((await ins.bind('a').run()).meta.changes).toBe(0);
});

test('a batch is all or nothing', async () => {
  await ensureTables(db);
  await expect(db.batch([
    db.prepare("INSERT INTO claims (key, at) VALUES ('a', 1)"),
    db.prepare('INSERT INTO no_such_table VALUES (1)'),
  ])).rejects.toThrow();
  expect((await db.prepare('SELECT count(*) AS n FROM claims').first<number>('n'))).toBe(0);
});

test('a batch answers each statement in order', async () => {
  await ensureTables(db);
  const [a, b] = await db.batch([db.prepare('SELECT 1 AS x'), db.prepare("INSERT INTO claims (key, at) VALUES ('a', 1)")]);
  expect([a.results, b.meta.changes]).toEqual([[{ x: 1 }], 1]);
});

test('the tables are made once, however often it is asked', async () => {
  await ensureTables(db);
  await ensureTables(db);
  await ensureTables(fromClient((db as any).client));
  expect(await db.prepare('SELECT count(*) AS n FROM migrations').first<number>('n')).toBe(MIGRATIONS.length);
  expect(await db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'closes'").first<number>('n')).toBe(1);
});
