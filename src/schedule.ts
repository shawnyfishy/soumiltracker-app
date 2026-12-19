import type { JobName } from './jobs.ts';

// When Vercel calls each job, in UTC. Its free plan runs a job once a day, anywhere inside the hour given, so each
// close job runs in the hour after its market's close settles, and again two hours later in case the first missed.
// Days are 0 (Sunday) to 6. The build copies this list into Vercel's settings.
const TIMES: [JobName, first: string, second: string][] = [
  ['india', '0 11 * * 1-5', '0 13 * * 1-5'], // closes 15:30 in Mumbai, 10:00 UTC
  ['qatar', '0 11 * * 0-4', '0 13 * * 0-4'], // closes 13:00 in Doha, 10:00 UTC; trades Sunday to Thursday
  ['uae', '0 12 * * 1-5', '0 14 * * 1-5'], // Dubai and Abu Dhabi close 15:00 local, 11:00 UTC
  ['usa', '0 22 * * 1-5', '0 0 * * 2-6'], // closes 16:00 in New York, 21:00 UTC in winter and 20:00 in summer
  ['daily', '0 4 * * *', '0 6 * * *'], // rupee rate, the S&P 500 check, Dubai homes, missing history
];

export const SCHEDULE: { path: string; schedule: string; job: JobName }[] = TIMES.flatMap(([job, first, second]) => [
  { path: `/api/jobs/${job}/1`, schedule: first, job },
  { path: `/api/jobs/${job}/2`, schedule: second, job },
]);
