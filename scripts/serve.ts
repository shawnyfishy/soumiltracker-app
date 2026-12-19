// Serves the built app on this PC the way Vercel does: the files in .vercel/output/static with the same headers,
// and the prices, password and jobs through the same function code, over a SQLite file instead of Turso.
//   npm run dev                                                  builds, then serves .data/local.db on port 4321
//   node scripts/serve.ts --port 8791 --db .data/mockup.db --freeze 2026-12-17T16:18:00Z
//   add --locked to ask for the password as the real app does (PASSWORD and SECRET must be set)
//   add --offline to refuse every request to another site, so a check never reaches the internet
// It answers only this PC (127.0.0.1), and only there does LOCAL=1 skip the password.
import { createClient } from '@libsql/client';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { handle } from '../src/app.ts';
import { fromClient } from '../src/db.ts';
import { nodeHandler } from '../src/node.ts';

const args = process.argv.slice(2), flag = (n: string) => args.includes(n) ? args[args.indexOf(n) + 1] : undefined;
const port = Number(flag('--port') ?? 4321), file = flag('--db') ?? '.data/local.db';
const OUT = '.vercel/output', STATIC = resolve(OUT, 'static');
if (!existsSync(OUT + '/config.json')) throw new Error('Build first: npm run build');

// The same routes and headers Vercel is given.
const config = JSON.parse(readFileSync(OUT + '/config.json', 'utf8'));
const HEADERS: Record<string, string> = config.routes[0].headers, API = new RegExp(config.routes[1].src);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml',
};

if (args.includes('--offline')) globalThis.fetch = async () => { throw new TypeError('Offline: this server asks no other site.'); };
mkdirSync(dirname(resolve(file)), { recursive: true });
const env = {
  ...process.env, DB: fromClient(createClient({ url: 'file:' + file })),
  FREEZE: flag('--freeze') ?? process.env.FREEZE, LOCAL: args.includes('--locked') ? undefined : '1',
} as Env;
const homes = { india: readFileSync('data/india.csv', 'utf8'), abuDhabi: readFileSync('data/abu-dhabi.csv', 'utf8') };
const app = nodeHandler(req => handle(req, env, homes));

createServer((req, res) => {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  const { pathname } = new URL(req.url ?? '/', 'http://here');
  if (API.test(pathname)) return void app(req, res);
  let path: string;
  try { path = decodeURIComponent(pathname); } catch { path = ''; }
  const target = resolve(STATIC, '.' + (path.endsWith('/') ? path + 'index.html' : path));
  if (!path || !target.startsWith(STATIC + sep) || !existsSync(target) || !statSync(target).isFile()) {
    res.statusCode = 404;
    return void res.end('Not found');
  }
  res.setHeader('Content-Type', TYPES[extname(target)] ?? 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.end(req.method === 'HEAD' ? undefined : readFileSync(target));
}).listen(port, '127.0.0.1', () => console.log(`Serving ${file} on http://localhost:${port}`));
