import { isIP } from 'node:net';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Company, CompanyLogo } from '../entities/index.js';
import { findLogo, type FetchBytes } from './icon.js';

const DAY = 86_400_000;
/** Found logos are refreshed monthly (served stale meanwhile); misses are retried weekly. */
const REFRESH_AFTER = 30 * DAY;
const RETRY_AFTER = 7 * DAY;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
// Some company sites answer bots with a challenge page; the icons are public
// brand assets, so a browser user agent is fine here.
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36';

export interface LogoFile { contentType: string; body: Buffer }

/** Icon URLs come from third-party HTML: never follow them to this machine or the LAN. */
export function isPublicHttpUrl(raw: string): boolean {
  let url: URL;
  try { url = new URL(raw); } catch { return false; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return !isIP(host) && host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local') && !host.endsWith('.internal') && host.includes('.');
}

const MAX_REDIRECTS = 5;

/** The body, or null once it passes `max` bytes (the rest is not downloaded). */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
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

/**
 * GET for third-party URLs. Redirects are followed by hand so every hop is
 * checked before it is requested: a public page must not be able to send us
 * to this machine or the LAN.
 */
export async function fetchPublicBytes(url: string, fetchImpl: typeof fetch = fetch): ReturnType<FetchBytes> {
  const signal = AbortSignal.timeout(10_000);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpUrl(current)) return null;
    const res = await fetchImpl(current, { headers: { 'user-agent': USER_AGENT, accept: '*/*' }, signal, redirect: 'manual' });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (location) {
      await res.body?.cancel();
      try { current = new URL(location, current).href; } catch { return null; }
      continue;
    }
    if (!res.ok) { await res.body?.cancel(); return null; }
    const body = await readCapped(res, MAX_PAGE_BYTES);
    return body && { contentType: res.headers.get('content-type'), body, url: current };
  }
  return null;
}

@Injectable()
export class LogosService {
  private readonly logger = new Logger(LogosService.name);
  private readonly inFlight = new Map<string, Promise<CompanyLogo | null>>();

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** The company's logo, fetching it on first request. Null means show initials. */
  async forSlug(slug: string, now = new Date()): Promise<LogoFile | null> {
    const company = await this.db.getRepository(Company).findOne({ where: { slug } });
    if (!company?.domain) return null;
    const cached = await this.db.getRepository(CompanyLogo).findOne({ where: { companyId: company.id } });
    const age = cached ? now.getTime() - cached.fetchedAt.getTime() : Infinity;
    const usable = cached?.body && cached.contentType && cached.domain === company.domain ? { contentType: cached.contentType, body: cached.body } : null;
    if (usable) {
      if (age > REFRESH_AFTER) void this.refresh(company).catch(() => undefined);
      return usable;
    }
    if (cached && cached.domain === company.domain && age < RETRY_AFTER) return null;
    const fresh = await this.refresh(company);
    return fresh?.body && fresh.contentType ? { contentType: fresh.contentType, body: fresh.body } : null;
  }

  /** One lookup per company at a time; concurrent requests share it. */
  private refresh(company: Company): Promise<CompanyLogo | null> {
    let pending = this.inFlight.get(company.id);
    if (!pending) {
      pending = this.lookUp(company).finally(() => this.inFlight.delete(company.id));
      this.inFlight.set(company.id, pending);
    }
    return pending;
  }

  private async lookUp(company: Company): Promise<CompanyLogo | null> {
    const domain = company.domain!;
    const logo = await findLogo(domain, fetchPublicBytes).catch((err: unknown) => {
      this.logger.warn(`Logo lookup failed for ${domain}: ${String(err)}`);
      return null;
    });
    const repo = this.db.getRepository(CompanyLogo);
    const previous = await repo.findOne({ where: { companyId: company.id } });
    // A failed refresh keeps the logo we already had for this domain.
    if (!logo && previous?.body && previous.domain === domain) {
      await repo.update(company.id, { fetchedAt: new Date() });
      return previous;
    }
    const row = repo.create({
      companyId: company.id,
      domain,
      contentType: logo?.contentType ?? null,
      body: logo ? Buffer.from(logo.body) : null,
      sourceUrl: logo?.url ?? null,
      fetchedAt: new Date(),
    });
    await repo.save(row);
    if (!logo) this.logger.log(`No logo found for ${company.name} (${domain}); showing initials`);
    return row;
  }
}
