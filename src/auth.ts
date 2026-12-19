import type { Db } from './db.ts';

// One password, set by Shawn in Vercel. The right one gives this device a signed cookie for 180 days: when it
// runs out and a signature that only SECRET can make. Changing SECRET signs every device out. A missing or
// short PASSWORD or SECRET locks the app rather than opening it.

const HERE = ['localhost', '127.0.0.1'];
const COOKIE = 's', KEEP = 180 * 86_400_000, HOUR = 3_600_000, MOST_WRONG = 20;
const PRIVATE = { 'Cache-Control': 'private, no-store' };

export const isLocal = (req: Request, env: Env) => env.LOCAL === '1' && HERE.includes(new URL(req.url).hostname);

/** Requests that change something must come from the app's own page. */
export const sameOrigin = (req: Request) => ['GET', 'HEAD'].includes(req.method) || req.headers.get('Origin') === new URL(req.url).origin;

const ready = (env: Env) => (env.PASSWORD?.length ?? 0) >= 12 && (env.SECRET?.length ?? 0) >= 32;
const said = (status: number, error: string) => Response.json({ error }, { status, headers: PRIVATE });
const text = new TextEncoder();

async function sign(secret: string, what: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Buffer.from(await crypto.subtle.sign('HMAC', key, text.encode(what))).toString('base64url');
}
/** Equal texts, compared so the time taken says nothing about where they differ. */
function same(a: string, b: string): boolean {
  const x = text.encode(a), y = text.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
function cookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/** The cookie's signature. It covers the password too, so changing PASSWORD or SECRET signs every device out. */
const ticket = (env: Env, until: string) => sign(env.SECRET!, `until:${until}\npassword:${env.PASSWORD}`);

/** True when this request comes from a device that signed in, or from this PC with LOCAL=1. */
export async function signedIn(req: Request, env: Env, now: number): Promise<boolean> {
  if (isLocal(req, env)) return true;
  if (!ready(env)) return false;
  const [until, mac, ...rest] = (cookie(req, COOKIE) ?? '').split('.');
  if (rest.length || !/^\d{13}$/.test(until) || !mac || Number(until) <= now) return false;
  return same(mac, await ticket(env, until));
}

/** Checks the password posted as JSON and gives this device its cookie. */
export async function login(req: Request, env: Env, db: Db, now: number): Promise<Response> {
  if (req.method !== 'POST') return said(405, 'Send the password with POST.');
  if (!sameOrigin(req)) return said(403, 'This page is private.');
  if (!ready(env)) return said(503, 'The app is not set up yet.');
  const wrong = await db.prepare('SELECT count(*) AS n FROM wrong_tries WHERE at > ?1').bind(now - HOUR).first<number>('n');
  if ((wrong ?? 0) >= MOST_WRONG) return said(429, 'Too many tries. Try again in an hour.');
  const given = await req.json().then((b: any) => typeof b?.password === 'string' ? b.password : null, () => null);
  // Both sides are signed first, so the comparison takes the same time whatever was typed.
  if (given === null || !same(await sign(env.SECRET!, 'password:' + given), await sign(env.SECRET!, 'password:' + env.PASSWORD))) {
    await db.batch([
      db.prepare('DELETE FROM wrong_tries WHERE at <= ?1').bind(now - HOUR),
      db.prepare('INSERT INTO wrong_tries (at) VALUES (?1)').bind(now),
    ]);
    return said(401, 'That password is not right.');
  }
  const until = now + KEEP;
  return new Response(null, {
    status: 204,
    headers: { ...PRIVATE, 'Set-Cookie': `${COOKIE}=${until}.${await ticket(env, String(until))}; Max-Age=${KEEP / 1000}; Path=/; HttpOnly; Secure; SameSite=Strict` },
  });
}
