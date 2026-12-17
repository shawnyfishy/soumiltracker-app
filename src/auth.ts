import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

const HERE = ['localhost', '127.0.0.1'];
const remote = new Map<string, JWTVerifyGetKey>();

/** Cloudflare Access's public keys, fetched once and kept while this copy of the Worker lives. */
function keysOf(team: string): JWTVerifyGetKey {
  if (!remote.has(team)) remote.set(team, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', team)));
  return remote.get(team)!;
}

export const isLocal = (req: Request, env: Env) => env.LOCAL === '1' && HERE.includes(new URL(req.url).hostname);

/**
 * The email of whoever is asking, or null to refuse them.
 * Cloudflare Access already stands in front, but this checks its signed login again, so a wrong setting there opens nothing.
 */
export async function requireUser(req: Request, env: Env, keys?: JWTVerifyGetKey): Promise<string | null> {
  const origin = req.headers.get('Origin');
  if (!['GET', 'HEAD'].includes(req.method) && origin !== new URL(req.url).origin) return null;
  if (isLocal(req, env)) return 'local';
  const { TEAM, AUD, ALLOWED } = env, token = req.headers.get('Cf-Access-Jwt-Assertion');
  if (!TEAM || !AUD || !ALLOWED || !token) return null;
  try {
    const { payload } = await jwtVerify(token, keys ?? keysOf(TEAM), { issuer: TEAM, audience: AUD, algorithms: ['RS256'], requiredClaims: ['exp', 'email'] });
    const email = String(payload.email).toLowerCase();
    return ALLOWED.toLowerCase().split(',').map(e => e.trim()).includes(email) ? email : null;
  } catch {
    return null;
  }
}
