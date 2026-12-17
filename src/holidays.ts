import type { Market } from './types.ts';

/**
 * closed: the exchange has published this date as a holiday.
 * unsure: a holiday is expected, but the exchange has not published it for this date.
 *         The app still expects trading, and says what could change it.
 * hours:  the exchange has published different hours for this date, in its own local time.
 */
export type Holidays = {
  source: string;
  checked: string;
  closed: Record<string, string>;
  unsure: Record<string, string>;
  hours: Record<string, [string, string]>;
};

/** Every date from `from` to `to`, both included, with the same reason. */
function days(from: string, to: string, reason: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000) out[new Date(t).toISOString().slice(0, 10)] = reason;
  return out;
}

// Islamic dates follow the moon, so these are the expected ones. Each exchange confirms its own a few days before.
const RAMADAN = days('2027-02-08', '2027-03-08', 'Ramadan hours');
const EID = { ...days('2027-03-09', '2027-03-12', 'Eid al-Fitr'), ...days('2027-05-15', '2027-05-19', 'Eid al-Adha') };

const uae = (source: string): Holidays => ({
  source,
  checked: '2026-12-17',
  closed: {},
  // Neither exchange had published its 2027 list on 17 December 2026.
  unsure: {
    ...RAMADAN, ...EID,
    '2027-01-01': 'New Year',
    ...days('2027-06-06', '2027-06-07', 'Islamic New Year'),
    ...days('2027-08-13', '2027-08-16', 'the Prophet’s birthday'),
    ...days('2027-12-02', '2027-12-03', 'National Day'),
  },
  hours: {},
});

export const HOLIDAYS: Record<Market, Holidays> = {
  Qatar: {
    source: 'https://www.qe.com.qa/en/moreinformationsearch',
    checked: '2026-12-17',
    closed: {},
    unsure: {
      ...RAMADAN, ...EID,
      // The holiday itself is Friday 18 December. No notice says whether Sunday replaces it.
      '2026-12-20': 'National Day',
      '2027-02-09': 'National Sport Day',
      '2027-03-07': 'the bank holiday',
    },
    hours: {},
  },
  Dubai: uae('https://www.dfm.ae/the-exchange/news-disclosures/settlement-trading-calendar'),
  'Abu Dhabi': uae('https://www.adx.ae/'),
  India: {
    source: 'https://www.bseindia.com/static/markets/marketinfo/listholi.aspx',
    checked: '2026-12-17',
    closed: { '2026-12-25': 'Christmas' },
    // The 2027 list usually appears between 5 and 20 December. Load it in full when it does.
    unsure: { '2027-01-26': 'Republic Day', '2027-03-26': 'Good Friday' },
    hours: {},
  },
  USA: {
    source: 'https://www.nyse.com/markets/hours-calendars',
    checked: '2026-12-17',
    closed: {
      '2026-12-25': 'Christmas',
      '2027-01-01': 'New Year',
      '2027-01-18': 'Martin Luther King Day',
      '2027-02-15': 'Washington’s Birthday',
      '2027-03-26': 'Good Friday',
      '2027-05-31': 'Memorial Day',
      '2027-06-18': 'Juneteenth',
      '2027-07-05': 'Independence Day',
      '2027-09-06': 'Labor Day',
      '2027-11-25': 'Thanksgiving',
      '2027-12-24': 'Christmas',
    },
    unsure: {},
    hours: { '2026-12-24': ['09:30', '13:00'], '2027-11-26': ['09:30', '13:00'] },
  },
};
