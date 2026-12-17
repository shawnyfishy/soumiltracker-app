/** A source did not answer, refused, or sent something that is not data. */
export class FeedDown extends Error {
  source: string;
  status: number;
  constructor(source: string, status: number) {
    super(`${source} is not responding (${status || 'no answer'})`);
    this.source = source;
    this.status = status;
  }
}

// Yahoo refuses any request that does not say what is asking.
export const AGENT = { 'User-Agent': 'Mozilla/5.0' };
export const PATIENCE = 6_000;

async function ask(source: string, url: string, f: typeof fetch, headers: Record<string, string>): Promise<Response> {
  let res: Response;
  try {
    res = await f(url, { headers, signal: AbortSignal.timeout(PATIENCE) });
  } catch {
    throw new FeedDown(source, 0);
  }
  if (!res.ok && res.status !== 304) throw new FeedDown(source, res.status);
  return res;
}

export async function get(source: string, url: string, f: typeof fetch): Promise<unknown> {
  const res = await ask(source, url, f, AGENT);
  try {
    return await res.json();
  } catch {
    throw new FeedDown(source, res.status);
  }
}

/** A whole file, or 'unchanged' when it is still the one `etag` names. */
export async function file(source: string, url: string, f: typeof fetch, etag?: string): Promise<{ text: string; etag: string } | 'unchanged'> {
  const res = await ask(source, url, f, etag ? { ...AGENT, 'If-None-Match': etag } : AGENT);
  if (res.status === 304) return 'unchanged';
  try {
    return { text: await res.text(), etag: res.headers.get('ETag') ?? '' };
  } catch {
    throw new FeedDown(source, res.status);
  }
}
