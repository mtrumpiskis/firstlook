import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, IsNull, MoreThan, Not, type EntityManager } from 'typeorm';
import { ADAPTERS } from '../collect/adapters/index.js';
import { makeChromeFetcher, makeFetcher } from '../collect/http.js';
import { jobLanguages, languagesInTitle } from './languages.js';
import { jobEmployment, jobWorkplace } from './worktype.js';
import type { Fetcher, RawJob } from '../collect/types.js';
import { Company, Job, JobEvent, JobSummary, JobVersion, Snapshot, Source } from '../entities/index.js';
import { classifyFamily, classifyLevel, isGenericPosting } from './classify.js';
import { diffJobs, isCollectable, mergeDuplicates, openSinceFor, removalsLookSafe, TRACKED_FIELDS, type FetchedJob, type JobFields } from './diff.js';
import { isComplianceRole, isIgaming } from './sectors.js';
import { fingerprint, groupDuplicates, regionFor, shownSql, STALE_AFTER_DAYS } from './location.js';

export interface SourceRunResult {
  sourceId: string;
  company: string;
  kind: string;
  ok: boolean;
  fetched: number;
  created: number;
  changed: number;
  reposted: number;
  removed: number;
  error?: string;
}

const REPOST_WINDOW_DAYS = 30;
const CONCURRENCY = 4;

/**
 * Collects every enabled source and writes what changed: snapshots, jobs,
 * versions and events. One source failing never stops the others, and a
 * failed or suspicious fetch never removes jobs.
 */
@Injectable()
export class PipelineService {
  private readonly logger = new Logger(PipelineService.name);
  private running: Promise<SourceRunResult[]> | null = null;
  private readonly fetcher: Fetcher;
  private readonly proxiedFetcher: Fetcher | null;
  private readonly chromeFetcher: Fetcher;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    config: ConfigService,
  ) {
    this.fetcher = makeFetcher(config.getOrThrow<string>('USER_AGENT'));
    const proxy = config.get<string>('SCRAPER_PROXY_URL');
    this.proxiedFetcher = proxy ? makeChromeFetcher(proxy) : null;
    this.chromeFetcher = makeChromeFetcher();
  }

  get isRunning(): boolean {
    return this.running !== null;
  }

  /** Runs all enabled sources (or one). A run already in progress is reused. */
  async runAll(onlySourceId?: string): Promise<SourceRunResult[]> {
    if (this.running) return this.running;
    this.running = this.doRun(onlySourceId).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async doRun(onlySourceId?: string): Promise<SourceRunResult[]> {
    const where = onlySourceId ? { id: onlySourceId } : { enabled: true };
    const sources = await this.db.getRepository(Source).find({ where });
    const companies = new Map(
      (await this.db.getRepository(Company).find()).map((c) => [c.id, c]),
    );
    const started = Date.now();
    const results: SourceRunResult[] = [];
    const queue = [...sources];
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        results.push(await this.runSource(s, companies.get(s.companyId)?.name ?? '?', !isIgaming(companies.get(s.companyId)?.segment ?? '')));
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    await this.refreshWorkTypes({ openOnly: true });
    await this.regroup();
    const staleSince = new Date(Date.now() - STALE_AFTER_DAYS * 86_400_000);
    const stale = sources.filter((s) => s.consecutiveFailures > 0 && results.some((r) => r.sourceId === s.id && !r.ok) && (!s.lastOkAt || s.lastOkAt < staleSince));
    if (stale.length) {
      this.logger.warn(`Stale for ${STALE_AFTER_DAYS}+ days, jobs hidden: ${stale.map((s) => `${companies.get(s.companyId)?.name ?? '?'} (${s.kind}/${s.key})`).join(', ')}`);
    }
    const sum = (k: keyof SourceRunResult) => results.reduce((n, r) => n + (Number(r[k]) || 0), 0);
    this.logger.log(
      `Run finished in ${Math.round((Date.now() - started) / 1000)}s: ${results.filter((r) => r.ok).length}/${results.length} sources ok, ` +
        `${sum('created')} new, ${sum('changed')} changed, ${sum('reposted')} reposted, ${sum('removed')} removed`,
    );
    return results;
  }

  /**
   * Recomputes `jobs.languages` from each title and its stored AI summary, so
   * a better rule (or the column's first deploy) fixes jobs already stored.
   */
  async refreshLanguages(): Promise<number> {
    const rows = await this.db
      .createQueryBuilder(Job, 'j')
      .leftJoin(JobSummary, 'm', 'm.jobId = j.id')
      .select(['j.id AS id', 'j.title AS title', 'j.languages AS languages', `m.summary -> 'languages' AS "summaryLanguages"`])
      .getRawMany<{ id: string; title: string; languages: string[]; summaryLanguages: unknown }>();
    let updated = 0;
    for (const r of rows) {
      const next = jobLanguages(r.title, r.summaryLanguages);
      if (next.join() !== [...(r.languages ?? [])].sort().join()) {
        await this.db.getRepository(Job).update(r.id, { languages: next });
        updated++;
      }
    }
    if (updated) this.logger.log(`Updated the languages of ${updated} jobs`);
    return updated;
  }

  /**
   * Recomputes `jobs.workplace` and `jobs.employment` from the hiring system's
   * fields, the title and the stored AI summary. Runs on boot (all jobs), after
   * every collection and after a new summary (open jobs, or the given ones).
   */
  async refreshWorkTypes(scope: { openOnly?: boolean; ids?: string[] } = {}): Promise<number> {
    const qb = this.db
      .createQueryBuilder(Job, 'j')
      .leftJoin(JobSummary, 'm', 'm.jobId = j.id')
      .select(['j.id AS id', 'j.title AS title', 'j.location AS location', 'j.remote AS remote', 'j.region AS region'])
      .addSelect(['j.feedWorkplace AS "feedWorkplace"', 'j.feedEmployment AS "feedEmployment"', 'j.workplace AS workplace', 'j.employment AS employment'])
      .addSelect(`m.summary ->> 'workArrangement'`, 'summaryWorkArrangement')
      .addSelect(`m.summary ->> 'employmentType'`, 'summaryEmploymentType');
    if (scope.ids) qb.where('j.id IN (:...ids)', { ids: scope.ids.length ? scope.ids : ['00000000-0000-0000-0000-000000000000'] });
    else if (scope.openOnly) qb.where('j.removedAt IS NULL');
    type Row = Parameters<typeof jobWorkplace>[0] & { id: string; workplace: string | null; employment: string | null };
    const rows = await qb.getRawMany<Row>();
    let updated = 0;
    for (const r of rows) {
      const next = { workplace: jobWorkplace(r), employment: jobEmployment(r) };
      if (next.workplace !== r.workplace || next.employment !== r.employment) {
        await this.db.getRepository(Job).update(r.id, next);
        updated++;
      }
    }
    if (updated && !scope.ids) this.logger.log(`Updated the work and job types of ${updated} jobs`);
    return updated;
  }

  /**
   * Re-applies the current classification rules to every job not fixed by
   * hand. Runs on boot, so improving a rule fixes jobs already stored. Not an
   * event: the job itself did not change.
   */
  async reclassify(): Promise<number> {
    const jobs = await this.db.getRepository(Job).find({
      where: { manualOverride: false },
      select: { id: true, companyId: true, title: true, department: true, location: true, remote: true, family: true, level: true, region: true, fingerprint: true },
    });
    let updated = 0;
    for (const j of jobs) {
      const region = regionFor(j.location, j.remote);
      const next = { family: classifyFamily(j.title, j.department), level: classifyLevel(j.title), region, fingerprint: fingerprint(j.companyId, j.title, region) };
      if (next.family !== j.family || next.level !== j.level || next.region !== j.region || next.fingerprint !== j.fingerprint) {
        await this.db.getRepository(Job).update(j.id, next);
        updated++;
      }
    }
    if (updated) this.logger.log(`Reclassified ${updated} jobs with the current rules`);
    await this.refreshLanguages();
    await this.refreshWorkTypes();
    await this.regroup();

    // Generic postings (talent pools, open applications) stored before the
    // filter existed are closed quietly: no "removed" event, since the
    // employer did not take anything down.
    const open = await this.db.getRepository(Job).find({ where: { removedAt: IsNull() }, select: { id: true, title: true } });
    const generic = open.filter((j) => isGenericPosting(j.title)).map((j) => j.id);
    if (generic.length) {
      await this.db.getRepository(Job).update({ id: In(generic) }, { removedAt: new Date() });
      this.logger.log(`Closed ${generic.length} generic postings (talent pools, open applications)`);
    }
    return updated;
  }

  /**
   * Folds open jobs that are the same role (same employer, title, region and
   * department) into one shown job: see `groupDuplicates`. Jobs no longer
   * shown (closed, hidden, stale) are unfolded, so a closed primary hands the
   * card to the next posting. Runs after every collection and on boot.
   */
  async regroup(): Promise<number> {
    const open = await this.db
      .createQueryBuilder(Job, 'j')
      .select(['j.id', 'j.companyId', 'j.title', 'j.region', 'j.department', 'j.firstSeenAt', 'j.groupedInto'])
      .where(`j.removedAt IS NULL AND ${shownSql('j', { grouped: true, allSectors: true })}`)
      .getMany();
    const next = groupDuplicates(open);
    const repo = this.db.getRepository(Job);
    let moved = 0;
    for (const j of open) {
      const into = next.get(j.id) ?? null;
      if (into !== j.groupedInto) {
        await repo.update(j.id, { groupedInto: into });
        moved++;
      }
    }
    const shownIds = new Set(open.map((j) => j.id));
    const leftover = (await repo.find({ where: { groupedInto: Not(IsNull()) }, select: { id: true } })).filter((j) => !shownIds.has(j.id));
    if (leftover.length) await repo.update({ id: In(leftover.map((j) => j.id)) }, { groupedInto: null });
    const folded = [...next.values()].filter(Boolean).length;
    if (moved || leftover.length) this.logger.log(`Regrouped postings of the same role: ${folded} folded into another job`);
    return folded;
  }

  /** `complianceOnly`: an employer outside iGaming, of which only the compliance jobs are kept (sectors.ts). */
  async runSource(source: Source, companyName: string, complianceOnly = false): Promise<SourceRunResult> {
    const result: SourceRunResult = {
      sourceId: source.id, company: companyName, kind: source.kind, ok: false,
      fetched: 0, created: 0, changed: 0, reposted: 0, removed: 0,
    };
    const now = new Date();
    const adapter = ADAPTERS[source.kind];
    try {
      if (!adapter) throw new Error(`No adapter for kind "${source.kind}"`);
      const read = await adapter.fetch(source.key, (adapter.proxied && this.proxiedFetcher) || (adapter.chrome ? this.chromeFetcher : this.fetcher));
      // The rest of such a board is not ours to archive: a big fintech's changes every hour.
      const jobs = complianceOnly ? read.jobs.filter((j) => isComplianceRole(j.title)) : read.jobs;
      const body = complianceOnly ? JSON.stringify(jobs) : read.body;
      result.fetched = jobs.length;
      await this.db.transaction(async (tx) => {
        await this.saveSnapshot(tx, source.id, body, jobs.length, now);
        Object.assign(result, await this.applyJobs(tx, source, jobs, now, complianceOnly ? read.jobs.length > 0 : undefined));
        await tx.update(Source, source.id, {
          lastRunAt: now, lastOkAt: now, lastJobCount: jobs.length, lastError: null, consecutiveFailures: 0,
        });
      });
      result.ok = true;
    } catch (err) {
      result.error = err instanceof Error ? err.message : String(err);
      this.logger.warn(`${companyName} (${source.kind}/${source.key}) failed: ${result.error}`);
      // If the database itself is the problem this fails too: the run must
      // still move on to the next source.
      await this.db.getRepository(Source).update(source.id, {
        lastRunAt: now, lastError: result.error.slice(0, 500), consecutiveFailures: source.consecutiveFailures + 1,
      }).catch((e: unknown) => this.logger.error(`Could not record the failure of ${companyName}: ${String(e)}`));
    }
    return result;
  }

  private async saveSnapshot(tx: EntityManager, sourceId: string, body: string, jobCount: number, now: Date) {
    const contentHash = createHash('sha256').update(body).digest('hex');
    const last = await tx.findOne(Snapshot, {
      where: { sourceId }, order: { fetchedAt: 'DESC' }, select: { id: true, contentHash: true },
    });
    if (last?.contentHash === contentHash) return;
    await tx.insert(Snapshot, { sourceId, fetchedAt: now, contentHash, body: gzipSync(body), jobCount });
  }

  /** `boardOk`: for a filtered board, whether the whole board came back; few matches prove nothing. */
  private async applyJobs(tx: EntityManager, source: Source, raw: RawJob[], now: Date, boardOk?: boolean) {
    const counts = { created: 0, changed: 0, reposted: 0, removed: 0 };
    const held = await tx.find(Job, { where: { sourceId: source.id } });
    const heldByExternal = new Map(held.map((h) => [h.externalId, h]));
    const fetched: (FetchedJob & { raw: RawJob })[] = mergeDuplicates(raw.filter(isCollectable))
      .map((r) => {
        const fields = fieldsOf(r);
        // A level fixed by hand must not read as a change on every run.
        const h = heldByExternal.get(r.externalId);
        if (h?.manualOverride) {
          fields.level = h.level;
          fields.region = h.region;
        }
        return { externalId: r.externalId, raw: r, fields };
      });
    const previousOpen = held.filter((h) => !h.removedAt).length;
    const diff = diffJobs(
      held.map((h) => ({ id: h.id, externalId: h.externalId, removedAt: h.removedAt, fields: fieldsOfJob(h) })),
      fetched,
      { allowRemovals: boardOk ?? removalsLookSafe(previousOpen, fetched.length) },
    );
    const event = (jobId: string, type: string, changes: Record<string, unknown> | null = null) =>
      tx.insert(JobEvent, { jobId, type, at: now, changes: changes as never });
    const version = (jobId: string, fields: Record<string, unknown>) =>
      tx.insert(JobVersion, { jobId, seenAt: now, fields: fields as never });
    const heldById = new Map(held.map((h) => [h.id, h]));
    const rawByExternal = new Map(fetched.map((f) => [f.externalId, f.raw]));

    // A source's first collection is a backfill: those jobs existed before we
    // watched, so they are "imported" (no New badge, not in the change feed's
    // "new" list) and dated from the employer's own posting date.
    const backfill = held.length === 0;

    // Recently removed jobs of this company, to spot a role closed and posted
    // again under a new id. A backfill also looks at jobs still open on the
    // company's other boards: an employer that changed hiring system leaves
    // them there, and the new system dates every role from the move.
    const since = new Date(now.getTime() - REPOST_WINDOW_DAYS * 86_400_000);
    const earlier = diff.created.length
      ? await tx.find(Job, {
        where: [
          { companyId: source.companyId, removedAt: MoreThan(since) },
          ...(backfill ? [{ companyId: source.companyId, removedAt: IsNull() }] : []),
        ],
        select: { id: true, fingerprint: true, openSince: true },
      })
      : [];
    // The same role under a new id inherits openSince, so its age does not restart.
    const earlierSince = new Map<string, Date[]>();
    for (const j of earlier) earlierSince.set(j.fingerprint, [...(earlierSince.get(j.fingerprint) ?? []), j.openSince]);

    for (const c of diff.created) {
      const r = rawByExternal.get(c.externalId)!;
      const region = regionFor(r.location, r.remote);
      const fp = fingerprint(source.companyId, r.title, region);
      const isRepost = !backfill && earlierSince.has(fp);
      const type = backfill ? 'imported' : isRepost ? 'reposted' : 'created';
      const firstSeenAt = backfill && r.postedAt && r.postedAt < now ? r.postedAt : now;
      const inserted = await tx.insert(Job, {
        companyId: source.companyId, sourceId: source.id, externalId: c.externalId,
        title: r.title, location: r.location, region, remote: r.remote, department: r.department, languages: languagesInTitle(r.title),
        ...feedFields(r),
        family: classifyFamily(r.title, r.department), level: c.fields.level, url: r.url, postedAt: r.postedAt,
        firstSeenAt, lastSeenAt: now, removedAt: null,
        openSince: openSinceFor(now, r.postedAt, earlierSince.get(fp)),
        lastEventType: type, lastEventAt: now, fingerprint: fp,
      });
      const id = inserted.identifiers[0].id as string;
      await version(id, { ...c.fields, url: r.url });
      await event(id, type);
      if (isRepost) counts.reposted++;
      else counts.created++;
    }

    for (const ch of diff.changed) {
      const h = heldById.get(ch.id)!;
      const r = rawByExternal.get(h.externalId)!;
      const region = regionFor(r.location, r.remote);
      await tx.update(Job, ch.id, {
        title: r.title, location: r.location, remote: r.remote, department: r.department, url: r.url, ...feedFields(r),
        languages: [...new Set([...h.languages, ...languagesInTitle(r.title)])].sort(),
        ...(h.manualOverride ? {} : { family: classifyFamily(r.title, r.department), level: ch.fields.level, region }),
        fingerprint: fingerprint(source.companyId, r.title, h.manualOverride ? h.region : region),
        lastSeenAt: now, lastEventType: 'changed', lastEventAt: now,
      });
      await version(ch.id, { ...ch.fields, url: r.url });
      await event(ch.id, 'changed', ch.changes);
      counts.changed++;
    }

    // Back under the same id: take the feed's current details, which may have
    // changed while it was down, and record them as a version.
    for (const ro of diff.reopened) {
      const h = heldById.get(ro.id)!;
      const r = rawByExternal.get(h.externalId)!;
      const region = h.manualOverride ? h.region : regionFor(r.location, r.remote);
      await tx.update(Job, ro.id, {
        title: r.title, location: r.location, remote: r.remote, department: r.department, url: r.url, ...feedFields(r),
        languages: [...new Set([...h.languages, ...languagesInTitle(r.title)])].sort(),
        ...(h.manualOverride ? {} : { family: classifyFamily(r.title, r.department), level: ro.fields.level, region }),
        fingerprint: fingerprint(source.companyId, r.title, region),
        removedAt: null, lastSeenAt: now, lastEventType: 'reposted', lastEventAt: now,
      });
      const changes = Object.fromEntries(TRACKED_FIELDS.filter((k) => h[k] !== ro.fields[k]).map((k) => [k, [h[k], ro.fields[k]]]));
      await version(ro.id, { ...ro.fields, url: r.url });
      await event(ro.id, 'reposted', { reopened: true, ...changes });
      counts.reposted++;
    }

    if (diff.unchanged.length) await tx.update(Job, { id: In(diff.unchanged) }, { lastSeenAt: now });
    for (const s of diff.silent) await tx.update(Job, s.id, { location: s.fields.location, lastSeenAt: now });
    // The hiring system's work and job type are not tracked fields: a change is a silent update.
    for (const id of [...diff.unchanged, ...diff.silent.map((s) => s.id)]) {
      const h = heldById.get(id)!;
      const next = feedFields(rawByExternal.get(h.externalId)!);
      if (next.feedWorkplace !== h.feedWorkplace || next.feedEmployment !== h.feedEmployment) await tx.update(Job, id, next);
    }

    if (diff.removed.length) {
      await tx.update(Job, { id: In(diff.removed), removedAt: IsNull() }, { removedAt: now, lastEventType: 'removed', lastEventAt: now });
      for (const id of diff.removed) await event(id, 'removed');
      counts.removed = diff.removed.length;
    }
    return counts;
  }
}

function feedFields(r: RawJob): { feedWorkplace: string; feedEmployment: string } {
  return { feedWorkplace: r.workplace ?? '', feedEmployment: r.employment ?? '' };
}

function fieldsOf(r: RawJob): JobFields {
  return { title: r.title, location: r.location, region: regionFor(r.location, r.remote), remote: r.remote, department: r.department, level: classifyLevel(r.title) };
}

function fieldsOfJob(j: Job): JobFields {
  return { title: j.title, location: j.location, region: j.region, remote: j.remote, department: j.department, level: j.level };
}
