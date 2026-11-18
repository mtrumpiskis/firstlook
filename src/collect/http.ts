import { Impit } from 'impit';
import type { FetchInit, Fetcher } from './types.js';

const ACCEPT = 'application/json, application/xml, text/xml, */*';

function check(status: number, url: string): void {
  if (status < 200 || status > 299) throw new Error(`HTTP ${status} for ${url}`);
}

/** Node fetch with a timeout and our user agent; throws on non-2xx. */
export function makeFetcher(userAgent: string, timeoutMs = 20_000): Fetcher {
  return async (url: string, init?: FetchInit) => {
    const res = await fetch(url, {
      method: init?.method ?? 'GET',
      headers: { 'user-agent': userAgent, accept: ACCEPT, ...(init ? { 'content-type': 'application/json' } : {}) },
      body: init?.body,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'follow',
    });
    check(res.status, url);
    return res.text();
  };
}

/**
 * For hosts that block by source IP (Workable's Cloudflare rate limit) or by
 * TLS fingerprint. impit sends a real Chrome TLS/HTTP2 handshake and headers;
 * proxyUrl (in prod the WARP SOCKS5 sidecar, socks5h://warp:1080) gives it a
 * different egress IP. Tested 18 Nov 2026: Workable answered 429 to the
 * plain client and to impit alone, 200 through WARP.
 */
export function makeProxiedFetcher(proxyUrl: string, timeoutMs = 30_000): Fetcher {
  const client = new Impit({ browser: 'chrome', timeout: timeoutMs, proxyUrl });
  return async (url: string, init?: FetchInit) => {
    // impit wants header tuples and a byte body, not a Headers object or string.
    const res = await client.fetch(url, {
      method: init?.method ?? 'GET',
      headers: [['accept', ACCEPT], ...(init ? [['content-type', 'application/json'] as [string, string]] : [])],
      body: init ? new TextEncoder().encode(init.body) : undefined,
    });
    check(res.status, url);
    return res.text();
  };
}
