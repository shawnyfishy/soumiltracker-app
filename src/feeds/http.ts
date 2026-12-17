/** A source did not answer, refused, or sent something that is not data. */
export class FeedDown extends Error {
  constructor(public source: string, public status: number) {
    super(`${source} is not responding (${status || 'no answer'})`);
  }
}

// Yahoo refuses any request that does not say what is asking.
export const AGENT = { 'User-Agent': 'Mozilla/5.0' };
export const PATIENCE = 6_000;

export async function get(source: string, url: string, f: typeof fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await f(url, { headers: AGENT, signal: AbortSignal.timeout(PATIENCE) });
  } catch {
    throw new FeedDown(source, 0);
  }
  if (!res.ok) throw new FeedDown(source, res.status);
  try {
    return await res.json();
  } catch {
    throw new FeedDown(source, res.status);
  }
}
