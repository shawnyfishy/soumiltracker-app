import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { beforeAll, describe, expect, test } from 'vitest';
import { requireUser } from '../src/auth.ts';

const TEAM = 'https://example.cloudflareaccess.com', AUD = 'the-app', URL_ = 'https://soumil.example.workers.dev/api/live';
let keys: JWTVerifyGetKey, sign: (edit?: { email?: string | null; aud?: string; iss?: string; exp?: string; alg?: string }) => Promise<string>, other: typeof sign;

beforeAll(async () => {
  const make = async (kid: string) => {
    const pair = await generateKeyPair('RS256', { extractable: true });
    const jwk = { ...(await exportJWK(pair.publicKey)), kid, alg: 'RS256' };
    return {
      jwk,
      sign: async (e: any = {}) => new SignJWT(e.email === null ? {} : { email: e.email ?? 'soumil@example.com' })
        .setProtectedHeader({ alg: 'RS256', kid }).setIssuer(e.iss ?? TEAM).setAudience(e.aud ?? AUD).setIssuedAt().setExpirationTime(e.exp ?? '1h').sign(pair.privateKey),
    };
  };
  const mine = await make('k1');
  keys = createLocalJWKSet({ keys: [mine.jwk] });
  sign = mine.sign;
  other = (await make('k1')).sign;
});

const env = (edit: Partial<Env> = {}) => ({ TEAM, AUD, ALLOWED: 'soumil@example.com, shawn@example.com', ...edit }) as Env;
const ask = (token?: string, init: RequestInit & { url?: string } = {}) =>
  new Request(init.url ?? URL_, { ...init, headers: { ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...(init.headers as object) } });

describe('who gets in', () => {
  test('a signed login for an allowed email', async () => {
    expect(await requireUser(ask(await sign()), env(), keys)).toBe('soumil@example.com');
    expect(await requireUser(ask(await sign({ email: 'SHAWN@Example.com' })), env(), keys)).toBe('shawn@example.com');
  });
  test('no token is refused', async () => expect(await requireUser(ask(), env(), keys)).toBeNull());
  test('a token that is not a token is refused', async () => expect(await requireUser(ask('abc'), env(), keys)).toBeNull());
  test('the wrong audience is refused', async () => expect(await requireUser(ask(await sign({ aud: 'another-app' })), env(), keys)).toBeNull());
  test('the wrong issuer is refused', async () => expect(await requireUser(ask(await sign({ iss: 'https://evil.cloudflareaccess.com' })), env(), keys)).toBeNull());
  test('an expired login is refused', async () => expect(await requireUser(ask(await sign({ exp: '-1m' })), env(), keys)).toBeNull());
  test('a login signed by someone else is refused', async () => expect(await requireUser(ask(await other()), env(), keys)).toBeNull());
  test('an email outside the list is refused', async () => expect(await requireUser(ask(await sign({ email: 'x@example.com' })), env(), keys)).toBeNull());
  test('part of an allowed email is refused', async () => expect(await requireUser(ask(await sign({ email: 'soumil' })), env(), keys)).toBeNull());
  test('a login without an email is refused', async () => expect(await requireUser(ask(await sign({ email: null })), env(), keys)).toBeNull());
  test.each(['TEAM', 'AUD', 'ALLOWED'] as const)('without the %s setting nobody gets in', async k => {
    expect(await requireUser(ask(await sign()), env({ [k]: undefined }), keys)).toBeNull();
    expect(await requireUser(ask(await sign()), env({ [k]: '' }), keys)).toBeNull();
  });
});

describe('on this PC', () => {
  test.each(['http://localhost:4321/', 'http://127.0.0.1:4321/'])('LOCAL=1 skips the login on %s', async url => {
    expect(await requireUser(ask(undefined, { url }), env({ LOCAL: '1' }), keys)).toBe('local');
  });
  test.each([URL_, 'https://localhost.evil.com/', 'https://soumil.example.workers.dev/?x=localhost'])('LOCAL=1 does nothing on %s', async url => {
    expect(await requireUser(ask(undefined, { url }), env({ LOCAL: '1' }), keys)).toBeNull();
  });
  test('localhost without LOCAL still needs the login', async () => {
    expect(await requireUser(ask(undefined, { url: 'http://localhost:4321/' }), env(), keys)).toBeNull();
  });
});

describe('changes sent from another site', () => {
  const post = async (headers: HeadersInit) => requireUser(ask(await sign(), { method: 'POST', headers }), env(), keys);
  test('are refused', async () => {
    expect(await post({ Origin: 'https://evil.example' })).toBeNull();
    expect(await post({ Origin: 'null' })).toBeNull();
    expect(await post({})).toBeNull();
  });
  test('are fine from our own page', async () => expect(await post({ Origin: 'https://soumil.example.workers.dev' })).toBe('soumil@example.com'));
});
