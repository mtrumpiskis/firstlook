import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { makeChromeFetcher, makeFetcher } from '../collect/http.js';
import type { Fetcher } from '../collect/types.js';
import type { AppConfig } from '../config.js';
import { Company, Job, JobDescription, JobSummary, Source } from '../entities/index.js';
import { descriptionRequest, usableDescription, type JobRef } from './description.js';
import { Limiter } from './limiter.js';
import { shownSql } from '../pipeline/location.js';

/** A failed fetch is retried this many times in total, at most every RETRY_AFTER_MS. */
const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 6 * 3_600_000;
/** Workable rate-limits by IP (through the proxy too): keep its share of a run small. */
const WORKABLE_PER_RUN = 25;
/** Description fetches at once, the backfill and page views together. */
const CONCURRENCY = 2;
/** Fetches a page view may queue behind; past this a view does not start one (the backfill will). */
const MAX_QUEUED = 20;

export interface DescribedJob extends JobRef {
  id: string;
}

/** A visible job with what the summary and description requests need. */
export interface JobRefRow extends DescribedJob {
  title: string;
  location: string;
  company: string;
  /** Removed from the employer's site. */
  closed: boolean;
}

/**
 * The employer's full job description, which the job pages show and Google's
 * job listings require. Fetched after each collection for open jobs that have
 * none yet (newest first, a capped number per run), and on demand when someone
 * opens a job before the backfill reached it.
 */
@Injectable()
export class DescriptionsService {
  private readonly logger = new Logger(DescriptionsService.name);
  private readonly get: Fetcher;
  private readonly proxiedGet: Fetcher;
  private readonly chromeGet: Fetcher;
  private readonly perRun: number;
  private readonly inflight = new Map<string, Promise<string | null>>();
  private readonly limiter = new Limiter(CONCURRENCY, MAX_QUEUED);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    config: ConfigService<AppConfig, true>,
  ) {
    this.get = makeFetcher(config.get('USER_AGENT', { infer: true }));
    const proxy = config.get('SCRAPER_PROXY_URL', { infer: true });
    this.proxiedGet = proxy ? makeChromeFetcher(proxy) : this.get;
    this.chromeGet = makeChromeFetcher();
    this.perRun = config.get('DESCRIPTION_FETCH_PER_RUN', { infer: true });
  }

  /** What is stored, without fetching. Older summaries carry their own copy. */
  async stored(jobId: string): Promise<string | null> {
    const row = await this.db.getRepository(JobDescription).findOne({ where: { jobId } });
    return row?.description ?? this.fromSummary(jobId);
  }

  private async fromSummary(jobId: string): Promise<string | null> {
    const summary = await this.db.getRepository(JobSummary).findOne({ where: { jobId }, select: { jobId: true, description: true } });
    return summary?.description ?? null;
  }

  /**
   * Stored text, or a fetch now if the job has none and is due a try. A page
   * view's fetch is skipped (null, no attempt recorded) when too many are
   * already queued.
   */
  async forJob(job: DescribedJob): Promise<string | null> {
    const row = await this.db.getRepository(JobDescription).findOne({ where: { jobId: job.id } });
    const text = row?.description ?? (await this.fromSummary(job.id));
    if (text) return text;
    if (row && !due(row, new Date())) return null;
    return this.fetch(job, row?.attempts ?? 0, true);
  }

  /** Fetches descriptions for open jobs that lack one. Returns how many were stored. */
  async backfill(limit = this.perRun): Promise<number> {
    if (limit <= 0) return 0;
    const retryBefore = new Date(Date.now() - RETRY_AFTER_MS);
    const rows = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Source, 's', 's.id = j.sourceId')
      .leftJoin(JobDescription, 'd', 'd.jobId = j.id')
      .leftJoin(JobSummary, 'm', 'm.jobId = j.id')
      .select(['j.id AS id', 'j.externalId AS "externalId"', 'j.url AS url', 's.kind AS kind', 's.key AS key', 'd.attempts AS attempts'])
      .where(`j.removedAt IS NULL AND ${shownSql('j', { allSectors: true })} AND m.jobId IS NULL`)
      .andWhere('(d.jobId IS NULL OR (d.description IS NULL AND d.attempts < :max AND d.fetchedAt < :retryBefore))', { max: MAX_ATTEMPTS, retryBefore })
      .orderBy('j.firstSeenAt', 'DESC')
      .limit(limit * 3)
      .getRawMany<DescribedJob & { attempts: number | null }>();
    let workable = 0;
    const queue = rows.filter((r) => r.kind !== 'workable' || ++workable <= WORKABLE_PER_RUN).slice(0, limit);
    let stored = 0;
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        if (await this.fetch(next, next.attempts ?? 0)) stored++;
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (rows.length) this.logger.log(`Descriptions: stored ${stored} of ${Math.min(rows.length, limit)} tried`);
    return stored;
  }

  /** The job, with what the description request needs. Null when hidden or missing. */
  async ref(jobId: string): Promise<JobRefRow | null> {
    const row = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Source, 's', 's.id = j.sourceId')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j.id AS id', 'j.title AS title', 'j.location AS location', 'j.externalId AS "externalId"', 'j.url AS url', 's.kind AS kind', 's.key AS key', 'c.name AS company', 'j.removedAt IS NOT NULL AS closed'])
      .where(`j.id = :jobId AND ${shownSql('j', { allSectors: true })}`, { jobId })
      .getRawOne<JobRefRow>();
    return row ?? null;
  }

  /** One fetch per job at a time, all of them through the shared limiter. */
  private fetch(job: DescribedJob, attempts: number, fromView = false): Promise<string | null> {
    const running = this.inflight.get(job.id);
    if (running) return running;
    const queued = this.limiter.run(() => this.fetchNow(job, attempts), { drop: fromView });
    if (!queued) return Promise.resolve(null);
    const work = queued.finally(() => this.inflight.delete(job.id));
    this.inflight.set(job.id, work);
    return work;
  }

  private async fetchNow(job: DescribedJob, attempts: number): Promise<string | null> {
    let description: string | null = null;
    try {
      const req = descriptionRequest(job);
      const body = await (req.proxied ? this.proxiedGet : req.chrome ? this.chromeGet : this.get)(req.url, req.headers ? { headers: req.headers } : undefined);
      description = usableDescription(req.extract(body));
    } catch (error) {
      this.logger.warn(`Description fetch failed for job ${job.id} (${job.kind}): ${(error as Error).message}`);
    }
    await this.db.getRepository(JobDescription).upsert({ jobId: job.id, description, attempts: attempts + 1, fetchedAt: new Date() }, ['jobId']);
    return description;
  }
}

function due(row: JobDescription, now: Date): boolean {
  return row.attempts < MAX_ATTEMPTS && now.getTime() - row.fetchedAt.getTime() >= RETRY_AFTER_MS;
}
