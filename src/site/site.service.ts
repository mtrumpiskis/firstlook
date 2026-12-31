import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Company, Job, JobSummary } from '../entities/index.js';
import type { JobSummaryContent } from '../summaries/summary.js';
import { jobPath, SHORT_ID_LENGTH } from './seo.js';
import { shownSql } from '../pipeline/location.js';
import { complianceSql } from '../pipeline/sectors.js';

export interface FacetCount { family: string; region: string; count: number; newest: Date }
export interface CompanyCount { id: string; slug: string; name: string; segment: string; count: number; newest: Date | null }
export interface SitemapJob { id: string; title: string; company: string; lastEventAt: Date }

/** Database reads behind the server-rendered pages. Open, visible jobs only unless stated. */
@Injectable()
export class SiteService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** iGaming employers' jobs, or with `allSectors` also the compliance jobs of fintech and crypto employers. */
  private open(opts: { allSectors?: boolean } = {}) {
    return this.db.createQueryBuilder(Job, 'j').where(`j.removedAt IS NULL AND ${shownSql('j', opts)}`);
  }

  /**
   * The job a /jobs/<slug> URL points at (open or closed, never hidden), with
   * its canonical path. A posting folded into another of the same role
   * answers with that one, so its URL redirects to the shown job.
   */
  async findJob(slug: string, prefix: string): Promise<{ id: string; companyId: string; path: string } | null> {
    if (prefix.length !== SHORT_ID_LENGTH) return null;
    // A range on the primary key: a LIKE on the id cast to text reads every row.
    const rows = await this.jobRows('j.id BETWEEN :from AND :to', { from: `${prefix}-0000-0000-0000-000000000000`, to: `${prefix}-ffff-ffff-ffff-ffffffffffff` });
    if (!rows.length) return null;
    const withPaths = rows.map((r) => ({ id: r.id, companyId: r.companyId, groupedInto: r.groupedInto, path: jobPath(r) }));
    const found = withPaths.find((r) => r.path === `/jobs/${slug}`) ?? withPaths[0];
    if (found.groupedInto) {
      const [primary] = await this.jobRows('j.id = :id', { id: found.groupedInto });
      if (primary) return { id: primary.id, companyId: primary.companyId, path: jobPath(primary) };
    }
    return { id: found.id, companyId: found.companyId, path: found.path };
  }

  private jobRows(where: string, params: Record<string, string>) {
    return this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j.id AS id', 'j.title AS title', 'j.companyId AS "companyId"', 'j.groupedInto AS "groupedInto"', 'c.name AS company'])
      .where(`${shownSql('j', { grouped: true, allSectors: true })} AND ${where}`, params)
      .limit(10)
      .getRawMany<{ id: string; title: string; companyId: string; groupedInto: string | null; company: string }>();
  }

  /** Open jobs per family and region, for landing pages, link lists and the sitemap. */
  async facetCounts(): Promise<FacetCount[]> {
    const rows = await this.open()
      .select('j.family', 'family')
      .addSelect('j.region', 'region')
      .addSelect('COUNT(*)::int', 'count')
      .addSelect('MAX(j.firstSeenAt)', 'newest')
      .groupBy('j.family')
      .addGroupBy('j.region')
      .getRawMany<{ family: string; region: string; count: number; newest: Date | string }>();
    return rows.map((r) => ({ ...r, newest: new Date(r.newest) }));
  }

  /** Open jobs on the whole site and how many employers they are at (the home page's counts). */
  async totals(): Promise<{ openJobs: number; companies: number }> {
    const row = await this.open()
      .select('COUNT(*)::int', 'openJobs')
      .addSelect('COUNT(DISTINCT j.companyId)::int', 'companies')
      .getRawOne<{ openJobs: number; companies: number }>();
    return row ?? { openJobs: 0, companies: 0 };
  }

  /** Every watched company with its open-job count (zero included), biggest first. */
  async companies(): Promise<CompanyCount[]> {
    const rows = await this.db
      .createQueryBuilder(Company, 'c')
      .leftJoin(Job, 'j', `j.companyId = c.id AND j.removedAt IS NULL AND ${shownSql('j', { allSectors: true })}`)
      .select(['c.id AS id', 'c.slug AS slug', 'c.name AS name', 'c.segment AS segment'])
      .addSelect('COUNT(j.id)::int', 'count')
      .addSelect('MAX(j.firstSeenAt)', 'newest')
      // Retired employers (all sources switched off) have no page.
      .where('EXISTS (SELECT 1 FROM sources s WHERE s."companyId" = c.id AND s.enabled = true)')
      .groupBy('c.id')
      .orderBy('count', 'DESC')
      .addOrderBy('c.name')
      .getRawMany<Omit<CompanyCount, 'newest'> & { newest: Date | string | null }>();
    return rows.map((r) => ({ ...r, newest: r.newest ? new Date(r.newest) : null }));
  }

  /** Companies hiring most for a family and/or region filter. */
  async topCompanies(filter: { family?: string; region?: string; hiddenFamilies?: string[] }, limit: number): Promise<{ name: string; slug: string; count: number }[]> {
    const qb = this.open()
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['c.name AS name', 'c.slug AS slug'])
      .addSelect('COUNT(*)::int', 'count');
    if (filter.family) qb.andWhere('j.family = :family', { family: filter.family });
    else if (filter.hiddenFamilies?.length) qb.andWhere('j.family NOT IN (:...hidden)', { hidden: filter.hiddenFamilies });
    if (filter.region) qb.andWhere('j.region = :region', { region: filter.region });
    return qb.groupBy('c.id').orderBy('count', 'DESC').addOrderBy('c.name').limit(limit).getRawMany();
  }

  /** Employers with open compliance roles, any sector, most first (/compliance-jobs). */
  async complianceCompanies(): Promise<{ name: string; slug: string; count: number }[]> {
    return this.open({ allSectors: true })
      .andWhere(complianceSql())
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['c.name AS name', 'c.slug AS slug'])
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('c.id').orderBy('count', 'DESC').addOrderBy('c.name')
      .getRawMany();
  }

  /** Open jobs of one company per region. */
  async companyRegions(companyId: string): Promise<{ region: string; count: number }[]> {
    return this.open({ allSectors: true })
      .andWhere('j.companyId = :companyId', { companyId })
      .select('j.region', 'region')
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('j.region')
      .orderBy('count', 'DESC')
      .getRawMany();
  }

  async summary(jobId: string): Promise<JobSummaryContent | null> {
    const row = await this.db.getRepository(JobSummary).findOne({ where: { jobId }, select: { jobId: true, summary: true } });
    return (row?.summary as JobSummaryContent | undefined) ?? null;
  }

  async sitemapJobs(): Promise<SitemapJob[]> {
    return this.open({ allSectors: true })
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j.id AS id', 'j.title AS title', 'c.name AS company', 'j.lastEventAt AS "lastEventAt"'])
      .orderBy('j.firstSeenAt', 'DESC')
      .getRawMany();
  }
}
