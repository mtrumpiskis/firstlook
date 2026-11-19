import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { ADAPTERS } from '../collect/adapters/index.js';
import { Company, Source } from '../entities/index.js';
import { RETIRED_SLUGS, WATCHLIST, WRONG_SOURCES } from './watchlist.js';

export interface AddSourceInput {
  company: string;
  slug?: string;
  segment?: string;
  hubs?: string[];
  domain?: string;
  kind: string;
  key: string;
}

@Injectable()
export class WatchlistService {
  private readonly logger = new Logger(WatchlistService.name);

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Upserts the code-defined watchlist and switches off retired employers and wrong boards. Never deletes anything. */
  async seed(): Promise<void> {
    let added = 0;
    for (const entry of WATCHLIST) {
      for (const s of entry.sources) {
        const isNew = await this.addSource({ company: entry.name, slug: entry.slug, segment: entry.segment, hubs: entry.hubs, domain: entry.domain, ...s });
        if (isNew) added++;
      }
    }
    if (added) this.logger.log(`Watchlist: ${added} new sources added`);

    const retired = await this.db.getRepository(Company).find({ where: { slug: In(RETIRED_SLUGS) }, select: { id: true } });
    if (retired.length) {
      const res = await this.db.getRepository(Source).update({ companyId: In(retired.map((c) => c.id)), enabled: true }, { enabled: false });
      if (res.affected) this.logger.log(`Watchlist: ${res.affected} sources of retired employers switched off`);
    }

    for (const wrong of WRONG_SOURCES) {
      const res = await this.db.getRepository(Source).update({ kind: wrong.kind, key: wrong.key, enabled: true }, { enabled: false });
      if (res.affected) this.logger.log(`Watchlist: switched off ${wrong.kind}:${wrong.key} (${wrong.why})`);
    }
  }

  /** Creates the company if needed, then the source. Returns true if the source is new. */
  async addSource(input: AddSourceInput): Promise<boolean> {
    if (!ADAPTERS[input.kind]) throw new Error(`Unknown source kind "${input.kind}". Known: ${Object.keys(ADAPTERS).join(', ')}`);
    const slug = input.slug ?? slugify(input.company);
    const companies = this.db.getRepository(Company);
    let company = await companies.findOne({ where: { slug } });
    if (!company) {
      company = await companies.save(companies.create({ name: input.company, slug, segment: input.segment ?? 'other', hubs: input.hubs ?? [], domain: input.domain ?? null }));
    } else if (input.domain && company.domain !== input.domain) {
      await companies.update(company.id, { domain: input.domain });
    }
    const sources = this.db.getRepository(Source);
    const existing = await sources.findOne({ where: { kind: input.kind, key: input.key } });
    if (existing) return false;
    await sources.save(sources.create({ companyId: company.id, kind: input.kind, key: input.key }));
    return true;
  }
}

export function slugify(name: string): string {
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
