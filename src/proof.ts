// Answers one question, behind the password at /proof: do the free sources answer from the host's servers?
export type ProofRow = { name: string; status: number; bytes: number; ms: number; newest: string | null };

const YAHOO = 'https://query1.finance.yahoo.com';
const spark = (symbols: string) => `${YAHOO}/v7/finance/spark?range=1d&interval=5m&symbols=${symbols.split(' ').join(',')}`;
const QATAR = 'QNBK IQCD QIBK ORDS MARK QGTS CBQK QEWS QFLS QNNS BRES DHBK QAMC MPHC VFQS GWCS QIIK UDCD'.replace(/\w+/g, '$&.QA');
const DUBAI = 'EMIRATESNBD DEWA EMAAR DIB EMAARDEV DU SALIK AIRARABIA DFM PARKIN EMPOWER TECOM DIC TALABAT TAALEEM GFH'.replace(/\w+/g, '$&.AE');

const gulfDate = (seconds: number) => new Date((seconds + 4 * 3600) * 1000).toISOString().slice(0, 10);
const latest = (dates: string[]) => dates.sort().at(-1) ?? null;
const sparkDate = (body: string) =>
  latest(JSON.parse(body).spark.result.map((r: any) => gulfDate(r.response[0].meta.regularMarketTime)));

const SOURCES: [string, string, (body: string) => string | null][] = [
  ['Qatar shares', spark(QATAR), sparkDate],
  ['Qatar index', `${YAHOO}/v8/finance/chart/%5EGNRI.QA?range=1d&interval=5m`,
    body => gulfDate(JSON.parse(body).chart.result[0].meta.regularMarketTime)],
  ['Dubai shares', spark(DUBAI), sparkDate],
  // FRED's official address. Its website version refused Cloudflare's servers; this one answers.
  ['S&P check', 'https://api.stlouisfed.org/fred/series/observations?series_id=SP500&file_type=json&sort_order=desc&limit=10&api_key=',
    body => JSON.parse(body).observations[0].date],
  // The largest file the app will ever read. Split in full so its processor time is measured.
  ['Dubai homes', 'https://raw.githubusercontent.com/datadubai/dubai-real-estate-dld/main/data/community_monthly.csv',
    body => latest(body.trimEnd().split('\n').slice(1).map(line => line.split(',')[2]))],
];

export async function proof(fetcher: typeof fetch, fredKey = ''): Promise<ProofRow[]> {
  return Promise.all(SOURCES.map(async ([name, url, newest]) => {
    const start = Date.now();
    try {
      const res = await fetcher(url.endsWith('api_key=') ? url + fredKey : url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15_000) });
      const body = await res.text();
      return { name, status: res.status, bytes: body.length, ms: Date.now() - start, newest: res.ok ? newest(body) : null };
    } catch {
      return { name, status: 0, bytes: 0, ms: Date.now() - start, newest: null };
    }
  }));
}
