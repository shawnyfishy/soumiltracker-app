import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { SCHEDULE } from '../src/schedule.ts';

// Builds once, then checks what Vercel is given: the pages, one function, the routes and the ten jobs.
const OUT = '.vercel/output';
let config: any, server: Server, base: string;
beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'ignore' });
  config = JSON.parse(readFileSync(OUT + '/config.json', 'utf8'));
  const fn = await import(pathToFileURL(OUT + '/functions/api.func/index.js').href);
  server = createServer(fn.default);
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 120_000);
afterAll(() => new Promise<void>(done => server.close(() => done())));

describe('what Vercel is given', () => {
  test('the pages and the fonts, and no file of the old host', () => {
    for (const f of ['index.html', 'app.js', 'style.css', 'fonts.css']) expect(existsSync(`${OUT}/static/${f}`), f).toBe(true);
    expect(existsSync(`${OUT}/static/_headers`)).toBe(false);
  });
  test('one Node function, as an ES module', () => {
    expect(JSON.parse(readFileSync(OUT + '/functions/api.func/.vc-config.json', 'utf8')))
      .toEqual({ runtime: 'nodejs24.x', handler: 'index.js', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: false, maxDuration: 60 });
    expect(JSON.parse(readFileSync(OUT + '/functions/api.func/package.json', 'utf8'))).toEqual({ type: 'module' });
  });
  test('the ten jobs, exactly as scheduled', () => {
    expect(config.version).toBe(3);
    expect(config.crons).toEqual(SCHEDULE.map(({ path, schedule }) => ({ path, schedule })));
  });
  test('every page carries the security headers', () => {
    expect(config.routes[0]).toEqual({
      src: '/(.*)', continue: true,
      headers: {
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
        'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      },
    });
  });
  test('the API goes to the function; everything else is a file', () => {
    const api = config.routes[1], re = new RegExp(api.src);
    expect(api.dest).toBe('/api?__path=/$1');
    for (const p of ['/api', '/api/live', '/api/jobs/india/1', '/api/shares/%5EGSPC']) expect(re.test(p), p).toBe(true);
    for (const p of ['/', '/app.js', '/apix', '/proof', '/proofs', '/fonts/a.woff2']) expect(re.test(p), p).toBe(false);
    expect(config.routes[2]).toEqual({ handle: 'filesystem' });
  });
});

describe('the built function', () => {
  test('answers without the password with nothing but a refusal, before touching the database', async () => {
    for (const path of ['/api/base', '/api/live', '/api?__path=/api/live']) {
      const res = await fetch(base + path);
      expect([path, res.status, res.headers.get('cache-control')]).toEqual([path, 401, 'private, no-store']);
    }
  });
  test('without a database a request that needs one gets a plain 500, not a crash', async () => {
    const res = await fetch(base + '/api/login', { method: 'POST', headers: { Origin: base }, body: '{"password":"x"}' });
    expect(res.status).toBe(500);
  });
});

describe('vercel.json', () => {
  test('runs the function in Mumbai, next to the Turso database', () => {
    // Launch day: the function ran in Washington (Vercel's default) and the database sits in Mumbai, so each of
    // the several database trips in a request crossed the world twice: 1.5 to 3 seconds a request.
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).regions).toEqual(['bom1']);
  });
});
