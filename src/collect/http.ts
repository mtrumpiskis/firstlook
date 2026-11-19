import { Impit } from 'impit';
import { publicFetch, readCapped } from './egress.js';
import type { FetchInit, Fetcher } from './types.js';

const ACCEPT = 'application/json, application/xml, text/xml, */*';

/**
 * The largest feed or description response we read. The biggest boards
 * (Teamtailor RSS with full descriptions) are a few MB; four sources run at
 * once inside a 384 MB heap.
 */
export const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;

function check(status: number, url: string): void {
  if (status < 200 || status > 299) throw new Error(`HTTP ${status} for ${url}`);
}

/**
 * Direct requests with a timeout and our user agent; throws on non-2xx.
 * Only public addresses, a capped body (see egress.ts): job URLs come from
 * third-party feeds, and the description fetch follows them.
 */
export function makeFetcher(userAgent: string, timeoutMs = 20_000, fetchImpl?: typeof fetch): Fetcher {
  return async (url: string, init?: FetchInit) => {
    const res = await publicFetch(url, {
      method: init?.method ?? 'GET',
      headers: { 'user-agent': userAgent, accept: ACCEPT, ...(init?.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(init?.jar?.size ? { cookie: [...init.jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...init?.headers },
      body: init?.body,
      timeoutMs,
      maxBytes: MAX_RESPONSE_BYTES,
    }, fetchImpl);
    if (init?.jar) {
      for (const line of res.headers.getSetCookie?.() ?? []) {
        const [pair] = line.split(';');
        const eq = pair.indexOf('=');
        if (eq > 0) init.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }
    check(res.status, url);
    return new TextDecoder().decode(res.body!);
  };
}

/**
 * A real Chrome TLS/HTTP2 handshake and headers (impit), optionally through a
 * proxy. For hosts that block by source IP (Workable's Cloudflare rate limit:
 * proxyUrl, in prod the WARP SOCKS5 sidecar socks5h://warp:1080) or by client
 * fingerprint (Workday answers Node's fetch with 429 from the Pi while curl
 * gets 200: no proxy needed). Tested 18 Nov 2026: Workable answered 429 to
 * the plain client and to impit alone, 200 through WARP. Only fixed hosts go
 * this way (Workable's API, `<tenant>.wdN.myworkdayjobs.com`), never a URL
 * taken from a feed: it skips egress.ts's address checks.
 */
export function makeChromeFetcher(proxyUrl?: string, timeoutMs = 30_000): Fetcher {
  const client = new Impit({ browser: 'chrome', timeout: timeoutMs, ...(proxyUrl ? { proxyUrl } : {}) });
  return async (url: string, init?: FetchInit) => {
    // impit wants header tuples and a byte body, not a Headers object or string.
    const res = await client.fetch(url, {
      method: init?.method ?? 'GET',
      headers: [
        ['accept', ACCEPT],
        ...(init?.body !== undefined ? [['content-type', 'application/json'] as [string, string]] : []),
        ...Object.entries(init?.headers ?? {}),
      ],
      body: init?.body !== undefined ? new TextEncoder().encode(init.body) : undefined,
    });
    check(res.status, url);
    const body = await readCapped(res, MAX_RESPONSE_BYTES);
    if (!body) throw new Error(`Response from ${url} is over ${MAX_RESPONSE_BYTES} bytes`);
    return new TextDecoder().decode(body);
  };
}
