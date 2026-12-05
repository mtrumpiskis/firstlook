/** One job as an adapter reads it from a source, before classification. */
export interface RawJob {
  /** Stable id within the source (the feed's own id). */
  externalId: string;
  title: string;
  /** Free-text location as published, e.g. "Sliema, Malta". */
  location: string;
  remote: boolean;
  /** The hiring system's own work-arrangement field as published ("Hybrid", "ON_SITE"), if it has one. */
  workplace?: string;
  /** The hiring system's own employment-type field as published ("Fixed-term contract", "Temp"), if it has one. */
  employment?: string;
  department: string;
  url: string;
  postedAt: Date | null;
}

export interface FetchResult {
  /** The raw response body (or bodies, joined), kept as a snapshot. */
  body: string;
  jobs: RawJob[];
}

/** A JSON POST (with a body), or a GET with extra headers. */
export interface FetchInit {
  method?: 'POST';
  body?: string;
  /** Extra request headers (HiBob wants the company in one). */
  headers?: Record<string, string>;
  /**
   * Cookies for one board's session (Dayforce): sent with the request and
   * updated from the response's Set-Cookie. Create one per fetch, never share.
   * Only the direct fetcher keeps it; the proxied one ignores it.
   */
  jar?: Map<string, string>;
}

export type Fetcher = (url: string, init?: FetchInit) => Promise<string>;

export interface Adapter {
  kind: string;
  /**
   * Sent through the scraper proxy when SCRAPER_PROXY_URL is set: for hosts
   * that rate-limit or block by source IP.
   */
  proxied?: boolean;
  /**
   * Sent with a Chrome fingerprint (impit), directly: for hosts that block
   * Node's own fetch (Workday). A proxied adapter already gets one.
   */
  chrome?: boolean;
  /** Reads every open job for a board key, following pagination. */
  fetch(key: string, get: Fetcher): Promise<FetchResult>;
}

export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * Tidies a location: drops empty parts ("Kyiv, , Ukraine") and a part that
 * repeats the one before it ("Tbilisi, Tbilisi, Georgia").
 */
export function place(value: unknown): string {
  return clean(value)
    .split('/')
    .map((segment) => {
      const parts = segment.split(',').map((p) => p.trim()).filter(Boolean);
      return parts.filter((p, i) => i === 0 || p.toLowerCase() !== parts[i - 1].toLowerCase()).join(', ');
    })
    .filter(Boolean)
    .join(' / ');
}
