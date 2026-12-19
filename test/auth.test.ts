import { beforeEach, describe, expect, test } from 'vitest';
import { isLocal, login, signedIn } from '../src/auth.ts';
import type { Db } from '../src/db.ts';
import { emptyDb } from './db.ts';

const APP = 'https://soumil.example.app', NOW = Date.parse('2026-12-19T10:00Z'), HOUR = 3_600_000, DAY = 24 * HOUR;
const PASSWORD = 'correct horse battery', SECRET = 'k'.repeat(40);
let db: Db;
const env = (edit: Partial<Env> = {}): Env => ({ DB: db, PASSWORD, SECRET, ...edit });
beforeEach(async () => { db = await emptyDb(); });

const post = (password: unknown, origin: string | null = APP) => new Request(APP + '/api/login', {
  method: 'POST', body: JSON.stringify({ password }),
  headers: { 'content-type': 'application/json', ...(origin ? { Origin: origin } : {}) },
});
const withCookie = (cookie: string | null, url = APP + '/api/live') => new Request(url, cookie ? { headers: { Cookie: cookie } } : {});
const cookieOf = (res: Response) => res.headers.get('Set-Cookie')?.split(';')[0] ?? null;
const signIn = async (e = env(), now = NOW) => cookieOf(await login(post(PASSWORD), e, db, now));
const errorOf = async (res: Response) => [res.status, ((await res.json()) as any).error];

describe('signing in', () => {
  test('the right password gives a cookie that lets later requests in', async () => {
    const res = await login(post(PASSWORD), env(), db, NOW);
    expect(res.status).toBe(204);
    expect(await signedIn(withCookie(cookieOf(res)), env(), NOW + DAY)).toBe(true);
  });
  test('the cookie is kept 180 days, cannot be read by scripts and goes only to this app over HTTPS', async () => {
    const parts = (await login(post(PASSWORD), env(), db, NOW)).headers.get('Set-Cookie')!.split('; ');
    expect(parts.slice(1).sort()).toEqual(['HttpOnly', 'Max-Age=15552000', 'Path=/', 'SameSite=Strict', 'Secure']);
  });
  test('a wrong password is refused and gives no cookie', async () => {
    const res = await login(post('correct horse batterz'), env(), db, NOW);
    expect(res.headers.get('Set-Cookie')).toBeNull();
    expect(await errorOf(res)).toEqual([401, 'That password is not right.']);
  });
  test.each([undefined, null, 5, '', { password: PASSWORD }])('a password of %j is refused', async given => {
    expect((await login(post(given), env(), db, NOW)).status).toBe(401);
  });
  test('a body that is not JSON is refused, not a fault', async () => {
    const req = new Request(APP + '/api/login', { method: 'POST', body: 'password=x', headers: { Origin: APP } });
    expect((await login(req, env(), db, NOW)).status).toBe(401);
  });
  test('a login posted from another address is refused', async () => {
    expect((await login(post(PASSWORD, 'https://evil.example'), env(), db, NOW)).status).toBe(403);
    expect((await login(post(PASSWORD, null), env(), db, NOW)).status).toBe(403);
  });
  test('only a POST signs in', async () => {
    expect((await login(new Request(APP + '/api/login'), env(), db, NOW)).status).toBe(405);
  });
});

describe('wrong tries', () => {
  test('after 20 wrong tries in an hour even the right password waits for the hour to pass', async () => {
    for (let i = 0; i < 20; i++) expect((await login(post('nope ' + i), env(), db, NOW + i * 60_000)).status).toBe(401);
    expect(await errorOf(await login(post(PASSWORD), env(), db, NOW + 30 * 60_000))).toEqual([429, 'Too many tries. Try again in an hour.']);
    expect((await login(post(PASSWORD), env(), db, NOW + 19 * 60_000 + HOUR + 1)).status).toBe(204);
  });
  test('19 wrong tries still let the right one in', async () => {
    for (let i = 0; i < 19; i++) await login(post('nope'), env(), db, NOW);
    expect((await login(post(PASSWORD), env(), db, NOW)).status).toBe(204);
  });
  test('old wrong tries are forgotten', async () => {
    for (let i = 0; i < 20; i++) await login(post('nope'), env(), db, NOW - 2 * HOUR);
    expect((await login(post(PASSWORD), env(), db, NOW)).status).toBe(204);
  });
  test('a device already signed in stays in while the password is locked', async () => {
    const cookie = await signIn();
    for (let i = 0; i < 25; i++) await login(post('nope'), env(), db, NOW);
    expect(await signedIn(withCookie(cookie), env(), NOW)).toBe(true);
  });
});

describe('who gets in', () => {
  test('no cookie, no entry', async () => {
    expect(await signedIn(withCookie(null), env(), NOW)).toBe(false);
  });
  test('a cookie that has run out is refused', async () => {
    const cookie = await signIn();
    expect(await signedIn(withCookie(cookie), env(), NOW + 179 * DAY)).toBe(true);
    expect(await signedIn(withCookie(cookie), env(), NOW + 180 * DAY)).toBe(false);
  });
  test('a cookie changed by hand is refused', async () => {
    const [until, mac] = (await signIn())!.slice(2).split('.');
    for (const forged of [`s=${Number(until) + DAY}.${mac}`, `s=${until}.${mac.slice(0, -2)}AA`, `s=${until}`, `s=${until}.`, 's=x.y', 's=']) {
      expect(await signedIn(withCookie(forged), env(), NOW), forged).toBe(false);
    }
  });
  test('changing SECRET signs every device out', async () => {
    const cookie = await signIn();
    expect(await signedIn(withCookie(cookie), env({ SECRET: 'z'.repeat(40) }), NOW)).toBe(false);
  });
  test('a cookie from before the password was changed lets nobody in', async () => {
    const cookie = await signIn();
    expect(await signedIn(withCookie(cookie), env({ PASSWORD: 'a new password, changed' }), NOW)).toBe(false);
    expect(await signedIn(withCookie(cookie), env(), NOW)).toBe(true);
  });
  test('the cookie is found among others', async () => {
    const cookie = await signIn();
    expect(await signedIn(withCookie(`a=1; ${cookie}; b=2`), env(), NOW)).toBe(true);
  });
  test.each([
    ['no password', { PASSWORD: undefined }], ['a short password', { PASSWORD: 'elevenchars' }],
    ['no secret', { SECRET: undefined }], ['a short secret', { SECRET: 'k'.repeat(31) }],
  ])('with %s nothing gets in, and the login says the app is not set up', async (_, edit) => {
    const cookie = await signIn();
    expect(await signedIn(withCookie(cookie), env(edit as Partial<Env>), NOW)).toBe(false);
    expect(await errorOf(await login(post(PASSWORD), env(edit as Partial<Env>), db, NOW))).toEqual([503, 'The app is not set up yet.']);
  });
});

describe('this PC', () => {
  test.each(['http://localhost:4321/api/live', 'http://127.0.0.1:4321/api/live'])('LOCAL=1 lets %s in without a password', async url => {
    expect(await signedIn(withCookie(null, url), env({ LOCAL: '1' }), NOW)).toBe(true);
    expect(isLocal(new Request(url), env({ LOCAL: '1' }))).toBe(true);
  });
  test.each([APP + '/api/live', 'https://localhost.evil.com/', 'https://soumil.example.app/?x=localhost'])('LOCAL=1 does nothing on %s', async url => {
    expect(await signedIn(withCookie(null, url), env({ LOCAL: '1' }), NOW)).toBe(false);
  });
  test('without LOCAL, localhost needs the password too', async () => {
    expect(await signedIn(withCookie(null, 'http://localhost:4321/api/live'), env(), NOW)).toBe(false);
  });
});
