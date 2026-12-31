import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { DataSource } from 'typeorm';
import type { AppConfig } from '../config.js';
import { Company, Job, JobDescription, JobSummary, Source } from '../entities/index.js';
import { DescriptionsService, type DescribedJob } from './descriptions.service.js';
import { jobLanguages } from '../pipeline/languages.js';
import { jobEmployment, jobWorkplace } from '../pipeline/worktype.js';
import { jobSummarySchema, SUMMARY_INSTRUCTIONS, summaryInput, type JobSummaryContent } from './summary.js';
import { shownSql } from '../pipeline/location.js';

export type SummaryResult =
  | { status: 'ready'; summary: JobSummaryContent; model: string; generatedAt: string }
  /**
   * disabled: no API key. closed: the job is gone, so none is made now.
   * busy: hourly cap reached. no_description: nothing to summarise. failed: fetch or model error.
   */
  | { status: 'unavailable'; reason: 'disabled' | 'closed' | 'busy' | 'no_description' | 'failed' };

const HOUR_MS = 3_600_000;
const FORMAT = zodTextFormat(jobSummarySchema, 'job_summary');

/**
 * AI summaries for the job modal and job pages, made on first view or by the
 * hourly backfill, and stored, so each job costs one model call ever.
 * Failures are not stored: the next view retries; the backfill skips a job
 * that failed earlier in this process.
 */
@Injectable()
export class SummariesService {
  private readonly logger = new Logger(SummariesService.name);
  private readonly openai: OpenAI | null;
  private readonly model: string;
  private readonly maxPerHour: number;
  /** One generation per job at a time, however many visitors open it. */
  private readonly inflight = new Map<string, Promise<SummaryResult>>();
  /** When each summary of the last hour was generated, for the hourly cap. */
  private generatedAt: number[] = [];
  private readonly backfillPerRun: number;
  /** Jobs whose summary failed during this process's backfills: not retried until restart. */
  private readonly backfillFailed = new Set<string>();

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly descriptions: DescriptionsService,
    config: ConfigService<AppConfig, true>,
  ) {
    const key = config.get('OPENAI_API_KEY', { infer: true });
    this.openai = key ? new OpenAI({ apiKey: key, timeout: 60_000, maxRetries: 1 }) : null;
    this.model = config.get('SUMMARY_MODEL', { infer: true });
    this.maxPerHour = config.get('SUMMARY_MAX_PER_HOUR', { infer: true });
    this.backfillPerRun = config.get('SUMMARY_BACKFILL_PER_RUN', { infer: true });
  }

  /**
   * null when the job does not exist or is hidden, stored summary or not.
   * Closed jobs keep a summary made while they were open but never get a new
   * one: each costs a model call, and nobody can apply any more.
   */
  async forJob(jobId: string): Promise<SummaryResult | null> {
    const job = await this.descriptions.ref(jobId);
    if (!job) return null;
    const stored = await this.db.getRepository(JobSummary).findOne({ where: { jobId } });
    if (stored) return ready(stored);
    if (job.closed) return { status: 'unavailable', reason: 'closed' };
    if (!this.openai) return { status: 'unavailable', reason: 'disabled' };

    const running = this.inflight.get(jobId);
    if (running) return running;
    const now = Date.now();
    this.generatedAt = this.generatedAt.filter((t) => now - t < HOUR_MS);
    if (this.generatedAt.length >= this.maxPerHour) return { status: 'unavailable', reason: 'busy' };
    this.generatedAt.push(now);

    const work = this.generate(job).finally(() => this.inflight.delete(jobId));
    this.inflight.set(jobId, work);
    return work;
  }

  /**
   * Summarises open jobs that already have a stored description and no summary,
   * newest first. Runs after the description backfill; separate from the
   * visitors' hourly cap. Returns how many were stored.
   */
  async backfill(limit = this.backfillPerRun): Promise<number> {
    if (!this.openai || limit <= 0) return 0;
    const rows = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Source, 's', 's.id = j.sourceId')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .innerJoin(JobDescription, 'd', 'd.jobId = j.id AND d.description IS NOT NULL')
      .leftJoin(JobSummary, 'm', 'm.jobId = j.id')
      .select(['j.id AS id', 'j.title AS title', 'j.location AS location', 'j.externalId AS "externalId"', 'j.url AS url', 's.kind AS kind', 's.key AS key', 'c.name AS company'])
      .where(`j.removedAt IS NULL AND ${shownSql('j', { allSectors: true })} AND m.jobId IS NULL`)
      .orderBy('j.firstSeenAt', 'DESC')
      .limit(limit + this.backfillFailed.size)
      .getRawMany<DescribedJob & { title: string; location: string; company: string }>();
    const queue = rows.filter((r) => !this.backfillFailed.has(r.id) && !this.inflight.has(r.id)).slice(0, limit);
    let stored = 0;
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const work = this.generate(job).finally(() => this.inflight.delete(job.id));
        this.inflight.set(job.id, work);
        if ((await work).status === 'ready') stored++;
        else this.backfillFailed.add(job.id);
      }
    };
    await Promise.all([worker(), worker()]);
    if (rows.length) this.logger.log(`Summaries: stored ${stored} in the backfill`);
    return stored;
  }

  private async generate(job: DescribedJob & { title: string; location: string; company: string }): Promise<SummaryResult> {
    const description = await this.descriptions.forJob(job);
    if (!description) return { status: 'unavailable', reason: 'no_description' };

    try {
      const response = await this.openai!.responses.create({
        model: this.model,
        instructions: SUMMARY_INSTRUCTIONS,
        input: summaryInput(job, description),
        text: { format: { type: 'json_schema', name: FORMAT.name, strict: true, schema: FORMAT.schema } },
        max_output_tokens: 4000,
        // Nothing kept on OpenAI's side beyond what their API policy requires.
        store: false,
      });
      if (response.status === 'incomplete') throw new Error(`incomplete: ${response.incomplete_details?.reason ?? 'unknown'}`);
      const summary = jobSummarySchema.parse(JSON.parse(response.output_text));
      const row = this.db.getRepository(JobSummary).create({
        jobId: job.id,
        description,
        summary,
        model: response.model,
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
      });
      await this.db.getRepository(JobSummary).save(row);
      // The description often names languages the title does not.
      await this.db.getRepository(Job).update(job.id, { languages: jobLanguages(job.title, summary.languages) });
      // ...and the work arrangement or contract terms the hiring system does not.
      const held = await this.db.getRepository(Job).findOne({
        where: { id: job.id },
        select: { id: true, title: true, location: true, remote: true, region: true, feedWorkplace: true, feedEmployment: true },
      });
      if (held) {
        const input = { title: held.title, location: held.location, remote: held.remote, region: held.region, feedWorkplace: held.feedWorkplace, feedEmployment: held.feedEmployment, summaryWorkArrangement: summary.workArrangement, summaryEmploymentType: summary.employmentType };
        await this.db.getRepository(Job).update(job.id, { workplace: jobWorkplace(input), employment: jobEmployment(input) });
      }
      this.logger.log(`Summarised job ${job.id} (${job.kind}, ${description.length} chars, ${row.inputTokens}/${row.outputTokens} tokens)`);
      return ready(row);
    } catch (error) {
      this.logger.warn(`Summary failed for job ${job.id}: ${(error as Error).message}`);
      return { status: 'unavailable', reason: 'failed' };
    }
  }
}

function ready(row: Pick<JobSummary, 'summary' | 'model' | 'createdAt'>): SummaryResult {
  return { status: 'ready', summary: row.summary as JobSummaryContent, model: row.model, generatedAt: row.createdAt.toISOString() };
}
