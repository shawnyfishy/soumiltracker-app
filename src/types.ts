export const MARKETS = ['Qatar', 'Dubai', 'Abu Dhabi', 'India', 'USA'] as const;
export type Market = (typeof MARKETS)[number];

/** One trading day at one exchange. `date` is the exchange's own date; times are UTC milliseconds. */
export type Session = { date: string; open: number; close: number };

/** A share or an index we follow. `symbol` is Yahoo's name for it, `code` the short one on screen. */
export type Instrument = {
  symbol: string; code: string; name: string; fullName: string;
  market: Market; currency: string; kind: 'share' | 'index'; position: number;
};
