// The visitor counter's rules, kept pure so they can be tested without a database.
// No cookies and nothing stored in the browser: a visitor is a hash of their
// IP and browser with a salt that lives in memory for one Malta day, so the
// same person cannot be linked across days and the IP is never stored.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { pagePath } from '../contact/contact.logic.js';

export const visitSchema = z.object({
  path: z.string().max(300).default(''),
  referrer: z.string().max(1000).default(''),
  /** The page's ?utm_source=, e.g. chatgpt.com. AI apps often send it without a referrer. */
  source: z.string().max(200).default(''),
});
export type VisitDto = z.infer<typeof visitSchema>;

/** A visitor counts as active "now" when seen in the last 5 minutes. */
export const ACTIVE_WINDOW_MS = 5 * 60_000;

/** New visitors stored per day at most: a flood of fake browsers stops being stored. */
export const VISITORS_MAX_PER_DAY = 50_000;

const BOT_UA = /bot|crawl|spider|slurp|scrape|headless|phantom|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpx|java\/|go-http|axios|node-fetch|monitor|uptime/i;

/** Crawlers, link previews, monitors and scripts, or no browser at all. */
export function isBot(userAgent: string | undefined): boolean {
  return !userAgent || userAgent.length < 20 || BOT_UA.test(userAgent);
}

/** The Malta calendar day of `now`, as YYYY-MM-DD. */
export function maltaDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Malta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** One visitor for one day. Unlinkable once the day's salt is gone. */
export function visitorHash(salt: string, ip: string, userAgent: string): string {
  return createHash('sha256').update(`${salt}\n${ip}\n${userAgent}`).digest('hex').slice(0, 32);
}

/** The referring site's host, or '' for direct visits and our own pages. */
export function referrerHost(referrer: string, ownHost: string | undefined): string {
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const own = (ownHost ?? '').toLowerCase().split(':')[0].replace(/^www\./, '');
    return host === own ? '' : host.slice(0, 120);
  } catch {
    return '';
  }
}

/**
 * Where a visit came from: the link's utm_source when it has a sane one
 * (ChatGPT, Claude and Perplexity add it, and their apps send no referrer),
 * otherwise the referring site's host. '' means direct.
 */
export function visitSource(referrer: string, utmSource: string, ownHost: string | undefined): string {
  const source = utmSource.trim().toLowerCase().replace(/^www\./, '');
  if (/^[a-z0-9][a-z0-9._-]{0,59}$/.test(source)) return source;
  return referrerHost(referrer, ownHost);
}

/** Cloudflare's CF-IPCountry as a two-letter code, or '' (unknown, Tor, local). */
export function countryCode(header: string | undefined): string {
  const code = (header ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1' ? code : '';
}

/** Same-site path only; the home page when the beacon sent nothing usable. */
export function visitPath(path: string): string {
  return pagePath(path) || '/';
}
