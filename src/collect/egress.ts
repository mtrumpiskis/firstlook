// Outbound requests to URLs we do not control (feed links, icon hrefs, the
// hosts named in feeds). They must never reach this machine, the Pi's LAN or
// the Docker network, and never pull an unbounded body into memory.
//
// Two layers: every URL (the first and each redirect) must be http(s) to a
// public-looking host name, and every connection checks the address the name
// actually resolved to, so a public name pointing at 192.168.x.x is refused too.
import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
blocked.addAddress('::', 'ipv6');
blocked.addAddress('::1', 'ipv6');
for (const [net, prefix] of [['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

/** True for an IP address on the public internet. IPv4-mapped IPv6 is judged by its IPv4 part. */
export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (!version) return false;
  return !blocked.check(ip, version === 6 ? 'ipv6' : 'ipv4');
}

/**
 * http(s) to a host name that is not local. IP literals are refused outright:
 * feeds and homepages name hosts, and a literal would skip the DNS check.
 */
export function isPublicHttpUrl(raw: string): boolean {
  let url: URL;
  try { url = new URL(raw); } catch { return false; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return !isIP(host) && host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local') && !host.endsWith('.internal') && host.includes('.');
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** dns.lookup for sockets: fails when any address the name resolves to is not public. */
export function publicLookup(hostname: string, options: LookupOptions, callback: LookupCallback, resolve = dnsLookup): void {
  resolve(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, []);
    const list = addresses;
    const bad = list.find((a) => !isPublicAddress(a.address));
    if (bad || !list.length) {
      const error: NodeJS.ErrnoException = new Error(`Refused ${hostname}: resolves to ${bad?.address ?? 'nothing'}, not a public address`);
      error.code = 'EPUBLICONLY';
      return callback(error, []);
    }
    if (options.all) callback(null, list);
    else callback(null, list[0].address, list[0].family);
  });
}

/** Connections from this agent only ever reach public addresses. */
const publicAgent = new Agent({ connect: { lookup: publicLookup as never } });

/** fetch() through the public-only agent. */
export const guardedFetch = ((input: string, init?: RequestInit) =>
  undiciFetch(input, { ...(init as object), dispatcher: publicAgent })) as unknown as typeof fetch;

/** The body, or null once it passes `max` bytes (the rest is not downloaded). */
export async function readCapped(res: { headers: Headers; body: ReadableStream<Uint8Array> | null }, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get('content-length') ?? 0) > max) { await res.body?.cancel(); return null; }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.length;
    if (size > max) return null; // leaving the loop cancels the stream
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export interface PublicFetchInit {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes: number;
  maxRedirects?: number;
}

export interface PublicResponse {
  ok: boolean;
  status: number;
  headers: Headers;
  /** The URL that answered, after redirects. */
  url: string;
  /** Null for an error status. */
  body: Uint8Array | null;
}

/**
 * A request to a third-party URL. Redirects are followed by hand so each hop
 * is checked before it is requested. Throws on a refused URL, too many
 * redirects or a body over `maxBytes`; an error status is returned, not thrown.
 */
export async function publicFetch(url: string, init: PublicFetchInit, fetchImpl: typeof fetch = guardedFetch): Promise<PublicResponse> {
  const signal = AbortSignal.timeout(init.timeoutMs ?? 20_000);
  const maxRedirects = init.maxRedirects ?? 5;
  let current = url;
  let method = init.method ?? 'GET';
  let body = init.body;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isPublicHttpUrl(current)) throw new Error(`Refused ${current}: not a public http(s) URL`);
    const res = await fetchImpl(current, { method, headers: init.headers, body, signal, redirect: 'manual' });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (location) {
      await res.body?.cancel();
      current = new URL(location, current).href;
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
        method = 'GET';
        body = undefined;
      }
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      return { ok: false, status: res.status, headers: res.headers, url: current, body: null };
    }
    const bytes = await readCapped(res, init.maxBytes);
    if (!bytes) throw new Error(`Response from ${current} is over ${init.maxBytes} bytes`);
    return { ok: true, status: res.status, headers: res.headers, url: current, body: bytes };
  }
  throw new Error(`Too many redirects from ${url}`);
}
