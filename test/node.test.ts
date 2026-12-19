import { createServer, type Server } from 'node:http';
import { afterEach, expect, test } from 'vitest';
import { nodeHandler } from '../src/node.ts';

let server: Server | undefined;
afterEach(() => new Promise<void>(done => server ? server.close(() => done()) : done()));

/** Serves `answer` on a free port and returns its address. */
const serve = async (answer: (req: Request) => Promise<Response>) => {
  server = createServer(nodeHandler(answer));
  await new Promise<void>(done => server!.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${(server.address() as any).port}`;
};

test('the app gets the method, address, headers and body as sent', async () => {
  let seen: any;
  const base = await serve(async req => {
    seen = { method: req.method, url: req.url, origin: req.headers.get('origin'), cookie: req.headers.get('cookie'), body: await req.text() };
    return new Response('ok');
  });
  await fetch(base + '/api/shares?x=1', { method: 'POST', headers: { Origin: base, Cookie: 's=1' }, body: '{"symbol":"QNBK.QA"}' });
  expect(seen).toEqual({ method: 'POST', url: base + '/api/shares?x=1', origin: base, cookie: 's=1', body: '{"symbol":"QNBK.QA"}' });
});

test('behind Vercel the address is https, as the browser sees it', async () => {
  let url = '';
  const base = await serve(async req => { url = req.url; return new Response('ok'); });
  await fetch(base + '/api/live', { headers: { 'X-Forwarded-Proto': 'https' } });
  expect(url).toBe(base.replace('http', 'https') + '/api/live');
});

test('the answer goes back whole: status, headers, every cookie and the body', async () => {
  const base = await serve(async () => {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
    headers.append('Set-Cookie', 'a=1; HttpOnly');
    headers.append('Set-Cookie', 'b=2; Secure');
    return new Response('{"x":"é"}', { status: 201, headers });
  });
  const res = await fetch(base + '/api/live');
  expect([res.status, res.headers.get('content-type'), res.headers.get('cache-control'), await res.text()])
    .toEqual([201, 'application/json', 'private, no-store', '{"x":"é"}']);
  expect(res.headers.getSetCookie()).toEqual(['a=1; HttpOnly', 'b=2; Secure']);
});

test('an empty answer stays empty', async () => {
  const base = await serve(async () => new Response(null, { status: 304, headers: { ETag: '"a"' } }));
  const res = await fetch(base + '/api/base');
  expect([res.status, res.headers.get('etag'), await res.text()]).toEqual([304, '"a"', '']);
});

test('a fault in the app gives a plain 500, not a hanging request', async () => {
  const base = await serve(async () => { throw new Error('secret detail'); });
  const res = await fetch(base + '/api/live');
  expect([res.status, await res.text()]).toEqual([500, '{"error":"Something went wrong here. Try again in a minute."}']);
});
