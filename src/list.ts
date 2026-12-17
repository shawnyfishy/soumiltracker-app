import type { Instrument, Market } from './types.ts';

/** Yahoo's ending for each market, and the currency its shares trade in. */
export const ENDINGS: Record<Market, string | null> = { Qatar: '.QA', Dubai: '.AE', 'Abu Dhabi': null, India: '.NS', USA: '' };
export const CURRENCY: Record<Market, string> = { Qatar: 'QAR', Dubai: 'AED', 'Abu Dhabi': 'AED', India: 'INR', USA: 'USD' };

const shares = (market: Market, rows: [code: string, name: string, fullName: string][]): Instrument[] =>
  rows.map(([code, name, fullName], position) => ({
    symbol: code + ENDINGS[market], code, name, fullName, market, currency: CURRENCY[market], kind: 'share', position,
  }));

// Yahoo's codes for the New York exchanges. The same ending-less symbol elsewhere is not what he means.
const AMERICAN = ['NYQ', 'NMS', 'NGM', 'NCM', 'ASE', 'PCX', 'BTS'];

/** Which of our markets a Yahoo symbol belongs to, or null if none. */
export function marketOf(symbol: string, exchange: string): Market | null {
  for (const m of ['Qatar', 'Dubai', 'India'] as const) if (symbol.endsWith(ENDINGS[m]!)) return m;
  return !symbol.includes('.') && AMERICAN.includes(exchange) ? 'USA' : null;
}
export const codeOf = (symbol: string) => symbol.replace(/\.(QA|AE|NS)$/, '');

const LEGAL = /[\s,]+(\([^)]*\)|P\.?J\.?S\.?C\.?|Q\.?P\.?S\.?C\.?|P\.?Q\.?S\.?C\.?|B\.?S\.?C\.?|S\.A\.B\. de C\.V\.|S\.A\.|N\.V\.|plc|Inc\.?|Corp(?:oration|\.)?|Company|Limited|Ltd\.?|& Co\.)$/i;
/** "Aramex PJSC" reads better as "Aramex". */
export function shortName(full: string): string {
  let name = full.trim().replace(/^The /, '');
  while (LEGAL.test(name)) name = name.replace(LEGAL, '');
  return name || full;
}

/** The first index of each market is the one the headline uses. These are always followed. */
export const INDEXES: Instrument[] = [
  { symbol: '^GNRI.QA', code: 'qe', name: 'QE Index', fullName: 'QE Index', market: 'Qatar', currency: 'QAR', kind: 'index', position: 0 },
  { symbol: 'DFMGI.AE', code: 'dfm', name: 'DFM General', fullName: 'DFM General Index', market: 'Dubai', currency: 'AED', kind: 'index', position: 0 },
  { symbol: 'FADGI.FGI', code: 'adx', name: 'ADX General', fullName: 'FTSE ADX General Index', market: 'Abu Dhabi', currency: 'AED', kind: 'index', position: 0 },
  { symbol: '^NSEI', code: 'nifty', name: 'NIFTY 50', fullName: 'NIFTY 50', market: 'India', currency: 'INR', kind: 'index', position: 0 },
  { symbol: '^BSESN', code: 'sensex', name: 'Sensex', fullName: 'S&P BSE Sensex', market: 'India', currency: 'INR', kind: 'index', position: 1 },
  { symbol: '^GSPC', code: 'spx', name: 'S&P 500', fullName: 'S&P 500', market: 'USA', currency: 'USD', kind: 'index', position: 0 },
  { symbol: '^IXIC', code: 'ndq', name: 'Nasdaq', fullName: 'Nasdaq Composite', market: 'USA', currency: 'USD', kind: 'index', position: 1 },
  { symbol: '^DJI', code: 'dow', name: 'Dow Jones', fullName: 'Dow Jones Industrial Average', market: 'USA', currency: 'USD', kind: 'index', position: 2 },
];

/** The 65 shares the app starts with. Soumil can change them from the search box. */
export const START: Instrument[] = [
  ...shares('Qatar', [
    ['QNBK', 'QNB', 'Qatar National Bank (Q.P.S.C.)'],
    ['IQCD', 'Industries Qatar', 'Industries Qatar Q.P.S.C.'],
    ['QIBK', 'Qatar Islamic Bank', 'Qatar Islamic Bank (Q.P.S.C.)'],
    ['ORDS', 'Ooredoo', 'Ooredoo Q.P.S.C.'],
    ['MARK', 'AlRayan Bank', 'AlRayan Bank Q.P.S.C.'],
    ['QGTS', 'Nakilat', 'Qatar Gas Transport Company Limited (Nakilat) (QPSC)'],
    ['CBQK', 'Commercial Bank', 'The Commercial Bank (P.S.Q.C.)'],
    ['QEWS', 'Nebras Energy', 'Nebras Energy Q.P.S.C.'],
    ['QFLS', 'Woqod', 'Qatar Fuel Company Q.P.S.C. ("WOQOD")'],
    ['QNNS', 'Milaha', 'Qatar Navigation Q.P.S.C.'],
    ['BRES', 'Barwa Real Estate', 'Barwa Real Estate Company Q.P.S.C.'],
    ['DHBK', 'Doha Bank', 'Doha Bank Q.P.S.C.'],
    ['QAMC', 'Qatar Aluminium', 'Qatar Aluminium Manufacturing Company Q.P.S.C.'],
    ['MPHC', 'Mesaieed Petrochemical', 'Mesaieed Petrochemical Holding Company Q.P.S.C.'],
    ['VFQS', 'Vodafone Qatar', 'Vodafone Qatar P.Q.S.C.'],
    ['GWCS', 'Gulf Warehousing', 'Gulf Warehousing Company Q.P.S.C.'],
    ['QIIK', 'International Islamic', 'Qatar International Islamic Bank (Q.P.S.C)'],
    ['UDCD', 'United Development', 'United Development Company Q.P.S.C.'],
  ]),
  ...shares('Dubai', [
    ['EMIRATESNBD', 'Emirates NBD', 'Emirates NBD Bank PJSC'],
    ['DEWA', 'DEWA', 'Dubai Electricity and Water Authority (PJSC)'],
    ['EMAAR', 'Emaar Properties', 'Emaar Properties PJSC'],
    ['DIB', 'Dubai Islamic Bank', 'Dubai Islamic Bank P.J.S.C.'],
    ['EMAARDEV', 'Emaar Development', 'Emaar Development PJSC'],
    ['DU', 'du', 'Emirates Integrated Telecommunications Company PJSC'],
    ['SALIK', 'Salik', 'Salik Company P.J.S.C.'],
    ['AIRARABIA', 'Air Arabia', 'Air Arabia PJSC'],
    ['DFM', 'Dubai Financial Market', 'Dubai Financial Market P.J.S.C.'],
    ['PARKIN', 'Parkin', 'Parkin Company P.J.S.C.'],
    ['EMPOWER', 'Empower', 'Emirates Central Cooling Systems Corporation'],
    ['TECOM', 'TECOM Group', 'TECOM Group PJSC'],
    ['DIC', 'Dubai Investments', 'Dubai Investments PJSC'],
    ['TALABAT', 'Talabat', 'Talabat Holding plc'],
    ['TAALEEM', 'Taaleem', 'Taaleem Holdings PJSC'],
    ['GFH', 'GFH Bank', 'GFH Bank B.S.C.'],
  ]),
  ...shares('India', [
    ['RELIANCE', 'Reliance Industries', 'Reliance Industries Limited'],
    ['HDFCBANK', 'HDFC Bank', 'HDFC Bank Limited'],
    ['BHARTIARTL', 'Bharti Airtel', 'Bharti Airtel Limited'],
    ['TCS', 'TCS', 'Tata Consultancy Services Limited'],
    ['ICICIBANK', 'ICICI Bank', 'ICICI Bank Limited'],
    ['SBIN', 'State Bank of India', 'State Bank of India'],
    ['INFY', 'Infosys', 'Infosys Limited'],
    ['ITC', 'ITC', 'ITC Limited'],
    ['HINDUNILVR', 'Hindustan Unilever', 'Hindustan Unilever Limited'],
    ['LT', 'Larsen & Toubro', 'Larsen & Toubro Limited'],
    ['MARUTI', 'Maruti Suzuki', 'Maruti Suzuki India Limited'],
    ['SUNPHARMA', 'Sun Pharma', 'Sun Pharmaceutical Industries Limited'],
    ['KOTAKBANK', 'Kotak Mahindra Bank', 'Kotak Mahindra Bank Limited'],
    ['AXISBANK', 'Axis Bank', 'Axis Bank Limited'],
    ['BAJFINANCE', 'Bajaj Finance', 'Bajaj Finance Limited'],
    ['TITAN', 'Titan', 'Titan Company Limited'],
  ]),
  ...shares('USA', [
    ['NVDA', 'NVIDIA', 'NVIDIA Corporation'],
    ['AAPL', 'Apple', 'Apple Inc.'],
    ['GOOGL', 'Alphabet', 'Alphabet Inc.'],
    ['MSFT', 'Microsoft', 'Microsoft Corporation'],
    ['AMZN', 'Amazon', 'Amazon.com, Inc.'],
    ['META', 'Meta', 'Meta Platforms, Inc.'],
    ['TSLA', 'Tesla', 'Tesla, Inc.'],
    ['BRK-B', 'Berkshire Hathaway', 'Berkshire Hathaway Inc.'],
    ['AVGO', 'Broadcom', 'Broadcom Inc.'],
    ['JPM', 'JPMorgan Chase', 'JPMorgan Chase & Co.'],
    ['LLY', 'Eli Lilly', 'Eli Lilly and Company'],
    ['V', 'Visa', 'Visa Inc.'],
    ['WMT', 'Walmart', 'Walmart Inc.'],
    ['XOM', 'ExxonMobil', 'ExxonMobil Holdings Corporation'],
    ['NFLX', 'Netflix', 'Netflix, Inc.'],
  ]),
];
