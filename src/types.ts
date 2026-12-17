export const MARKETS = ['Qatar', 'Dubai', 'Abu Dhabi', 'India', 'USA'] as const;
export type Market = (typeof MARKETS)[number];

/** One trading day at one exchange. `date` is the exchange's own date; times are UTC milliseconds. */
export type Session = { date: string; open: number; close: number };
