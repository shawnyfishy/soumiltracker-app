import { expect, test } from 'vitest';
import { proof } from '../src/proof.ts';
import { text } from './fixtures.ts';

const saved: [RegExp, string][] = [
  [/spark.*QNBK\.QA/, 'spark-qatar-1d-5m.json'],
  [/chart\/%5EGNRI\.QA/, 'chart-qe-1d-5m.json'],
  [/spark.*EMAAR\.AE/, 'spark-dubai-1d-5m.json'],
  [/community_monthly\.csv/, 'dubai/community_monthly.csv'],
];
const fake = (async (url: RequestInfo | URL, init?: RequestInit) => {
  if (!new Headers(init?.headers).get('User-Agent')) return new Response('Too Many Requests', { status: 429 }); // as Yahoo does
  if (/api\.stlouisfed\.org.*api_key=k$/.test(String(url)))
    return Response.json({ observations: [{ date: '2026-12-16', value: '6974.08' }], padding: 'x'.repeat(1000) });
  const hit = saved.find(([re]) => re.test(String(url)));
  return hit ? new Response(await text(hit[1])) : new Response('no', { status: 404 });
}) as typeof fetch;

test('reads every source once and reports the newest date in each', async () => {
  const rows = await proof(fake, 'k');
  expect(rows.map(r => r.name)).toEqual(['Qatar shares', 'Qatar index', 'Dubai shares', 'S&P check', 'Dubai homes']);
  expect(rows.every(r => r.status === 200 && r.bytes > 1000)).toBe(true);
  expect(rows.map(r => r.newest)).toEqual(['2026-12-17', '2026-12-17', '2026-12-17', '2026-12-16', '2026-11']);
});

test('a refused source is reported, not thrown', async () => {
  const rows = await proof((async () => new Response('Too Many Requests', { status: 429 })) as typeof fetch, 'k');
  expect(rows.map(r => [r.status, r.newest])).toEqual(Array(5).fill([429, null]));
});

test('a source that cannot be reached is reported as status 0', async () => {
  const rows = await proof((async () => { throw new TypeError('network'); }) as unknown as typeof fetch, 'k');
  expect(rows.every(r => r.status === 0)).toBe(true);
});
