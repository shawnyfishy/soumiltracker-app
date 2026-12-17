import { json, text } from './fixtures.ts';

// A stand-in for the outside world that answers with the real responses saved on 17 December 2026.

type Edit = (body: any, url: URL) => any;
export type Fake = { fetch: typeof fetch; urls: string[]; edit: (pattern: RegExp, how: Edit | number) => void; reset: () => void };

const SPARK: [end: RegExp, file: string][] = [
  [/\.QA$/, 'spark-qatar-1d-5m.json'], [/\.AE$/, 'spark-dubai-1d-5m.json'], [/\.NS$/, 'spark-india-1d-5m.json'], [/^[A-Z-]+$/, 'spark-usa-1d-5m.json'], [/=X$/, 'spark-fx-1mo-1d.json'],
];
const CHART: Record<string, string> = {
  '^GNRI.QA': 'chart-qe-1d-5m.json', 'DFMGI.AE': 'chart-dfm-1d-5m.json', 'FADGI.FGI': 'chart-adx-1d-5m.json', '^NSEI': 'chart-nifty-1d-5m.json',
  '^BSESN': 'chart-sensex-1d-5m.json', '^GSPC': 'chart-spx-1d-5m.json', '^IXIC': 'chart-ndq-1d-5m.json', '^DJI': 'chart-dow-1d-5m.json',
};
const YEAR: Record<string, string> = {
  'QNBK.QA': 'chart-QNBK.QA-1y-1d.json', 'EMAAR.AE': 'chart-EMAAR.AE-1y-1d.json', 'RELIANCE.NS': 'chart-RELIANCE.NS-1y-1d.json',
  'ARMX.AE': 'chart-ARMX.AE-1y-1d.json', NVDA: 'chart-NVDA-1y-1d.json', NFLX: 'chart-NFLX-2y-1d-split.json',
};

async function answer(url: URL): Promise<any> {
  if (url.hostname === 'raw.githubusercontent.com') return text('dubai/' + url.pathname.split('/').at(-1)!);
  if (url.hostname === 'api.stlouisfed.org') return { observations: [{ date: '2026-12-17', value: '.' }, { date: '2026-12-16', value: '6974.08' }] };
  if (url.pathname === '/v1/finance/search') {
    const q = url.searchParams.get('q')!.toLowerCase();
    return json(q === 'aramex' ? 'search-aramex.json' : 'search-coca-cola.json');
  }
  if (url.pathname === '/v7/finance/spark') {
    const want = url.searchParams.get('symbols')!.split(','), daily = url.searchParams.get('interval') === '1d';
    if (want.length > 20) return null;
    const files = daily ? ['spark-qatar-1mo-1d.json', 'spark-indexes-5d-1d.json', 'spark-fx-1mo-1d.json'] : SPARK.filter(([end]) => want.some(s => end.test(s))).map(([, f]) => f);
    const rows = (await Promise.all(files.map(f => json(f)))).flatMap(b => b.spark.result);
    const seen = new Map(rows.map(r => [r.symbol, r]));
    for (const s of want) { // a share saved only as a full chart
      const c = !daily && !seen.has(s) && s === 'ARMX.AE' ? (await json(YEAR[s])).chart.result[0] : null;
      if (c) seen.set(s, { symbol: s, response: [{ meta: c.meta, timestamp: [], indicators: { quote: [{}] } }] });
    }
    return { spark: { result: want.map(s => seen.get(s)).filter(Boolean), error: null } };
  }
  const symbol = decodeURIComponent(url.pathname.split('/').at(-1)!);
  const file = (url.searchParams.get('range') === '1d' ? CHART : YEAR)[symbol];
  return file ? json(file) : null;
}

export function fakeYahoo(): Fake {
  let edits: [RegExp, Edit | number][] = [];
  const urls: string[] = [];
  return {
    urls,
    edit: (pattern, how) => void edits.unshift([pattern, how]),
    reset: () => { edits = []; urls.length = 0; },
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      urls.push(String(input));
      if (!new Headers(init?.headers).get('User-Agent')) return new Response('Too Many Requests', { status: 429 });
      const hits = edits.filter(([p]) => p.test(String(input)));
      const status = hits.find(([, how]) => typeof how === 'number');
      if (status) return new Response('no', { status: status[1] as number });
      let body = await answer(url);
      for (const [, how] of hits) body = (how as Edit)(body, url);
      if (typeof body === 'string') { // a file, which answers "not changed" to anyone who already has it
        const ETag = `"${[...body].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)}"`;
        return new Headers(init?.headers).get('If-None-Match') === ETag ? new Response(null, { status: 304 }) : new Response(body, { headers: { ETag } });
      }
      return body ? Response.json(body) : new Response('not found', { status: 404 });
    }) as typeof fetch,
  };
}

/** Changes one share inside a many-share answer. */
export const inSpark = (symbol: string, how: (r: any) => void): Edit => body => {
  const row = body?.spark?.result?.find((r: any) => r.symbol === symbol);
  if (row) how(row.response[0]);
  return body;
};
