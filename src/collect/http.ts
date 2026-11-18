import type { Fetcher } from './types.js';

/** A GET with a timeout and our user agent; throws on non-2xx. */
export function makeFetcher(userAgent: string, timeoutMs = 20_000): Fetcher {
  return async (url: string) => {
    const res = await fetch(url, {
      headers: { 'user-agent': userAgent, accept: 'application/json, application/xml, text/xml, */*' },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.text();
  };
}
