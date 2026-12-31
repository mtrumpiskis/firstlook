import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, In, IsNull } from 'typeorm';
import { Company, Job, JobEvent, Signup, Source } from '../entities/index.js';
import { jobPath } from '../site/seo.js';
import { dateKind, displayStatus, historyEntry, httpUrl, jobAge, linkedinState, maltaMidnight, MIXED_ORDER_SQL, mixedOrderParams, OLD_AFTER_DAYS, STATUS_WINDOW_DAYS, type HistoryEntry, type JobAge } from './jobs.logic.js';
import { joinLocations, shownSql } from '../pipeline/location.js';
import { complianceSql, isIgaming } from '../pipeline/sectors.js';
import { FILTER_EXCLUDED_LANGUAGES } from '../pipeline/languages.js';
import { hiringActivity, HIRING_WINDOW_DAYS, type HiringActivity } from './hiring.js';

/** A language needs this many open jobs to get a filter pill. */
const MIN_LANGUAGE_JOBS = 3;

export interface JobQuery {
  q?: string;
  family?: string;
  levels?: string[];
  regions?: string[];
  /** Jobs asking for any of these spoken languages (canonical names). */
  languages?: string[];
  /** onsite | hybrid | remote (see pipeline/worktype.ts). Jobs whose work type is unknown never match. */
  workplaces?: string[];
  /** full-time | part-time | contract | internship. Unknown never matches. */
  employments?: string[];
  statuses?: string[];
  since?: 'today' | '7d';
  /** recent: first posted under OLD_AFTER_DAYS ago; old: at least that. */
  age?: 'recent' | 'old';
  unseen?: boolean;
  companyId?: string;
  /** List this region's jobs first (the visitor's country). Ignored when regions are filtered. */
  prefer?: string;
  /** Include families left out of the default view (company pages show everything). */
  allFamilies?: boolean;
  /** Compliance roles only, at every employer we watch: iGaming, fintech and crypto (/compliance-jobs). */
  compliance?: boolean;
  offset: number;
  limit: number;
}

export interface JobCard {
  id: string;
  /** The job's own page on the site. */
  path: string;
  title: string;
  company: string;
  companySlug: string;
  /** Logo image URL, or null when the company has no domain (show initials). */
  logo: string | null;
  location: string;
  region: string;
  remote: boolean;
  /** onsite | hybrid | remote, or null when no source says. */
  workplace: string | null;
  /** full-time | part-time | contract | internship, or null when no source says. */
  employment: string | null;
  family: string;
  level: string;
  status: string;
  url: string;
  firstSeenAt: string;
  /** Earliest moment the role is known to have been listed (survives reposts). */
  openSince: string;
  /** seen: print "first seen" from firstSeenAt; posted: print "posted" from openSince. */
  dateKind: 'seen' | 'posted';
  /** recent | old (90+ days) | very-old (a year or more), from openSince. */
  age: JobAge;
  linkedin: string;
  linkedinLagDays: number | null;
}

export interface JobDetail extends JobCard {
  department: string;
  postedAt: string | null;
  lastSeenAt: string;
  closed: boolean;
  removedAt: string | null;
  externalId: string;
  companyDomain: string | null;
  viaRecruiter?: boolean;
  /** False for a fintech or crypto employer: it has only compliance jobs here. */
  igaming?: boolean;
  history: HistoryEntry[];
}

/** Families left out of the default "All" view (still reachable by pill or search). */
export const DEFAULT_HIDDEN_FAMILIES = ['Retail'];

/** The company columns selected next to a job (getRawAndEntities raw row). */
interface CompanyRaw { c_name: string; c_slug: string; c_domain: string | null }

/** Search text as a LIKE literal: "100%" must not match everything. */
export const likeLiteral = (value: string) => value.replace(/[\\%_]/g, '\\$&');

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class JobsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Open, visible jobs matching the query, newest first with employers mixed (see MIXED_ORDER_SQL; the preferred region's first, if set). */
  async search(query: JobQuery, now = new Date()): Promise<{ matching: number; jobs: JobCard[] }> {
    const qb = this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j', 'c.name', 'c.slug', 'c.domain'])
      // One employer's list, and the compliance list, are not limited to iGaming.
      .where(`j.removedAt IS NULL AND ${shownSql('j', { allSectors: Boolean(query.companyId || query.compliance) })}`);
    if (query.compliance) qb.andWhere(complianceSql());
    if (query.q) {
      const q = `%${likeLiteral(query.q)}%`;
      qb.andWhere(new Brackets((w) => {
        w.where('j.title ILIKE :q', { q }).orWhere('c.name ILIKE :q', { q });
      }));
    }
    if (query.family && query.family !== 'All') qb.andWhere('j.family = :family', { family: query.family });
    // Betting-shop and venue roles outnumber everything else at some operators;
    // they stay one pill away instead of filling the default view.
    else if (!query.q && !query.allFamilies && !query.compliance) qb.andWhere('j.family NOT IN (:...hidden)', { hidden: DEFAULT_HIDDEN_FAMILIES });
    if (query.levels?.length) qb.andWhere('j.level IN (:...levels)', { levels: query.levels });
    if (query.regions?.length) qb.andWhere('j.region IN (:...regions)', { regions: query.regions });
    if (query.languages?.length) qb.andWhere('j.languages && CAST(:languages AS text[])', { languages: query.languages });
    if (query.workplaces?.length) qb.andWhere('j.workplace IN (:...workplaces)', { workplaces: query.workplaces });
    if (query.employments?.length) qb.andWhere('j.employment IN (:...employments)', { employments: query.employments });
    if (query.companyId) qb.andWhere('j.companyId = :companyId', { companyId: query.companyId });
    if (query.unseen) qb.andWhere('j.linkedinCheckedAt IS NOT NULL AND j.linkedinSeenAt IS NULL');
    if (query.since === 'today') qb.andWhere('j.firstSeenAt >= :since', { since: maltaMidnight(now) });
    if (query.since === '7d') qb.andWhere('j.firstSeenAt >= :since', { since: new Date(now.getTime() - 7 * 86_400_000) });
    const oldBefore = new Date(now.getTime() - OLD_AFTER_DAYS * 86_400_000);
    if (query.age === 'recent') qb.andWhere('j.openSince > :oldBefore', { oldBefore });
    if (query.age === 'old') qb.andWhere('j.openSince <= :oldBefore', { oldBefore });
    if (query.statuses?.length) {
      const types = query.statuses.map((s) => ({ New: 'created', Changed: 'changed', Reposted: 'reposted' })[s]).filter(Boolean);
      qb.andWhere('j.lastEventType IN (:...types) AND j.lastEventAt >= :recent', {
        types: types.length ? types : ['none'],
        recent: new Date(now.getTime() - STATUS_WINDOW_DAYS * 86_400_000),
      });
    }
    const matching = await qb.getCount();
    if (query.prefer && !query.regions?.length) qb.orderBy('CASE WHEN j.region = :prefer THEN 0 ELSE 1 END', 'ASC').setParameter('prefer', query.prefer);
    // Company pages stay strictly newest first; the main feed mixes employers.
    if (query.companyId) qb.addOrderBy('j.firstSeenAt', 'DESC').addOrderBy('j.postedAt', 'DESC', 'NULLS LAST');
    else qb.addOrderBy(MIXED_ORDER_SQL, 'DESC').setParameters(mixedOrderParams(now));
    const rows = await qb.addOrderBy('j.id').offset(query.offset).limit(query.limit).getRawAndEntities();
    await this.withGroupLocations(rows.entities);
    const jobs = rows.entities.map((j, i) => this.card(j, rows.raw[i], now));
    return { matching, jobs };
  }

  /**
   * A role posted several times is shown once (`groupedInto`): its card names
   * every place it was posted for. Rewrites `location` on the given entities.
   */
  private async withGroupLocations(jobs: Job[]): Promise<void> {
    if (!jobs.length) return;
    const members = await this.db.getRepository(Job).find({
      where: { groupedInto: In(jobs.map((j) => j.id)), removedAt: IsNull() },
      select: { groupedInto: true, location: true },
      order: { firstSeenAt: 'ASC', id: 'ASC' },
    });
    for (const j of jobs) {
      const places = members.filter((m) => m.groupedInto === j.id).map((m) => m.location);
      if (places.length) j.location = joinLocations([j.location, ...places]);
    }
  }

  private card(j: Job, c: CompanyRaw | undefined, now: Date): JobCard {
    const li = linkedinState(j.linkedinCheckedAt, j.linkedinSeenAt);
    return {
      id: j.id, path: jobPath({ id: j.id, title: j.title, company: c?.c_name ?? '' }), title: j.title, company: c?.c_name ?? '', companySlug: c?.c_slug ?? '', logo: c?.c_domain ? `/api/logos/${c.c_slug}` : null, location: j.location, region: j.region, remote: j.remote,
      workplace: j.workplace, employment: j.employment,
      family: j.family, level: j.level, status: displayStatus(j.lastEventType, j.lastEventAt, now), url: httpUrl(j.url),
      firstSeenAt: j.firstSeenAt.toISOString(), openSince: j.openSince.toISOString(),
      dateKind: dateKind(j.firstSeenAt, j.postedAt, j.openSince), age: jobAge(j.openSince, now), linkedin: li,
      linkedinLagDays: li === 'seen' && j.linkedinSeenAt ? Math.max(0, Math.round((j.linkedinSeenAt.getTime() - j.firstSeenAt.getTime()) / 86_400_000)) : null,
    };
  }

  /** One job for the detail modal, with its change history. Hidden jobs do not exist. */
  async detail(id: string, now = new Date()): Promise<JobDetail | null> {
    const row = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j', 'c.name', 'c.slug', 'c.domain', 'c.segment'])
      .where(`j.id = :id AND ${shownSql('j', { allSectors: true })}`, { id })
      .getRawAndEntities();
    const job = row.entities[0];
    if (!job) return null;
    await this.withGroupLocations([job]);
    const events = await this.db.getRepository(JobEvent).find({ where: { jobId: id }, order: { at: 'DESC', id: 'DESC' }, take: 20 });
    return {
      ...this.card(job, row.raw[0], now),
      department: job.department,
      postedAt: job.postedAt?.toISOString() ?? null,
      lastSeenAt: job.lastSeenAt.toISOString(),
      closed: job.removedAt !== null,
      removedAt: job.removedAt?.toISOString() ?? null,
      externalId: job.externalId,
      viaRecruiter: row.raw[0]?.c_segment === 'recruiter',
      igaming: isIgaming(row.raw[0]?.c_segment ?? ''),
      companyDomain: (row.raw[0] as CompanyRaw | undefined)?.c_domain ?? null,
      history: events.map((e) => historyEntry(e.type, e.at, e.changes)),
    };
  }

  /** Counts for the pills and header: families and regions with open jobs. */
  async summary() {
    const base = () => this.db.createQueryBuilder(Job, 'j').where(`j.removedAt IS NULL AND ${shownSql()}`);
    const families = await base().select('j.family', 'name').addSelect('COUNT(*)::int', 'count').groupBy('j.family').orderBy('count', 'DESC').getRawMany<{ name: string; count: number }>();
    const regions = await base().select('j.region', 'name').addSelect('COUNT(*)::int', 'count').groupBy('j.region').orderBy('count', 'DESC').getRawMany<{ name: string; count: number }>();
    // English is left out: nearly every job asks for it. Rare languages too, so the group stays short.
    const languages = await this.db
      .createQueryBuilder()
      .select('l.name', 'name').addSelect('COUNT(*)::int', 'count')
      .from((sub) => sub.select('unnest(j.languages)', 'name').from(Job, 'j').where(`j.removedAt IS NULL AND ${shownSql()}`), 'l')
      .where('l.name NOT IN (:...excluded)', { excluded: FILTER_EXCLUDED_LANGUAGES })
      .groupBy('l.name').having('COUNT(*) >= :min', { min: MIN_LANGUAGE_JOBS })
      .orderBy('count', 'DESC').addOrderBy('l.name')
      .getRawMany<{ name: string; count: number }>();
    const counted = (column: 'workplace' | 'employment') => base()
      .select(`j.${column}`, 'name').addSelect('COUNT(*)::int', 'count')
      .andWhere(`j.${column} IS NOT NULL`).groupBy(`j.${column}`)
      .getRawMany<{ name: string; count: number }>();
    const workplaces = await counted('workplace');
    const employments = await counted('employment');
    const { companies } = (await base().select('COUNT(DISTINCT j.companyId)::int', 'companies').getRawOne<{ companies: number }>()) ?? { companies: 0 };
    const { checked } = (await base().select('COUNT(*)::int', 'checked').andWhere('j.linkedinCheckedAt IS NOT NULL').getRawOne<{ checked: number }>()) ?? { checked: 0 };
    const last = await this.db.getRepository(Source).createQueryBuilder('s').select('MAX(s.lastOkAt)', 'at').getRawOne<{ at: Date | null }>();
    return {
      total: families.filter((f) => !DEFAULT_HIDDEN_FAMILIES.includes(f.name)).reduce((n, f) => n + f.count, 0),
      allIncludingHidden: families.reduce((n, f) => n + f.count, 0),
      companies,
      families,
      regions,
      languages,
      workplaces,
      employments,
      linkedinChecked: checked > 0,
      updatedAt: last?.at ? new Date(last.at).toISOString() : null,
    };
  }

  /**
   * One employer's hiring activity on the site's (European) jobs: open roles
   * and their age, and over the last HIRING_WINDOW_DAYS what opened, closed and
   * was reposted. Folded duplicates count once (`shownSql`). See hiring.ts.
   */
  async hiringActivity(companyId: string, now = new Date()): Promise<HiringActivity> {
    const day = 86_400_000;
    const { since } = (await this.db.getRepository(Source).createQueryBuilder('s')
      .select('MIN(s.createdAt)', 'since').where('s.companyId = :companyId AND s.enabled = true', { companyId })
      .getRawOne<{ since: Date | null }>()) ?? { since: null };
    const event = (type: string) => `EXISTS (SELECT 1 FROM job_events e WHERE e."jobId" = j.id AND e.type = '${type}')`;
    // Closed roles whose start we know: seen appearing, or dated by the employer.
    const knownStart = `j.removedAt > :win AND (NOT ${event('imported')} OR j.postedAt IS NOT NULL)`;
    const row = await this.db.createQueryBuilder(Job, 'j')
      .select('COUNT(*) FILTER (WHERE j.removedAt IS NULL)::int', 'openNow')
      .addSelect('COUNT(*) FILTER (WHERE j.removedAt IS NULL AND j.openSince <= :d90)::int', 'openOver90Days')
      .addSelect('COUNT(*) FILTER (WHERE j.removedAt IS NULL AND j.openSince <= :d365)::int', 'openOverAYear')
      .addSelect(`COUNT(*) FILTER (WHERE j.firstSeenAt > :win AND ${event('created')})::int`, 'opened')
      .addSelect('COUNT(*) FILTER (WHERE j.removedAt > :win)::int', 'closed')
      .addSelect(`COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM job_events e WHERE e."jobId" = j.id AND e.type = 'reposted' AND e.at > :win))::int`, 'reposts')
      .addSelect(`percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM j.removedAt - j.openSince) / 86400) FILTER (WHERE ${knownStart})`, 'medianDaysToClose')
      .addSelect(`COUNT(*) FILTER (WHERE ${knownStart})::int`, 'closedWithKnownStart')
      .where(`j.companyId = :companyId AND ${shownSql()}`, { companyId })
      .setParameters({
        win: new Date(now.getTime() - HIRING_WINDOW_DAYS * day),
        d90: new Date(now.getTime() - 90 * day),
        d365: new Date(now.getTime() - 365 * day),
      })
      .getRawOne<Record<string, number | string | null>>();
    const num = (v: unknown) => Number(v ?? 0);
    return hiringActivity({
      watchedSince: since ? new Date(since) : null,
      openNow: num(row?.openNow), openOver90Days: num(row?.openOver90Days), openOverAYear: num(row?.openOverAYear),
      opened: num(row?.opened), closed: num(row?.closed), reposts: num(row?.reposts),
      medianDaysToClose: row?.medianDaysToClose === null || row?.medianDaysToClose === undefined ? null : Number(row.medianDaysToClose),
      closedWithKnownStart: num(row?.closedWithKnownStart),
    }, now);
  }

  /** hiringActivity by company slug, for the agency MCP. Null when unknown. */
  async hiringActivityBySlug(slug: string, now = new Date()): Promise<{ company: string; slug: string; activity: HiringActivity | null } | null> {
    const company = await this.db.getRepository(Company).findOne({ where: { slug }, select: { id: true, name: true, slug: true, segment: true } });
    if (!company) return null;
    return { company: company.name, slug: company.slug, activity: company.segment === 'recruiter' || !isIgaming(company.segment) ? null : await this.hiringActivity(company.id, now) };
  }

  /** Events since a moment, for the agency MCP and the daily email. */
  async eventsSince(since: Date, limit: number) {
    return this.db
      .createQueryBuilder(JobEvent, 'e')
      .innerJoin(Job, 'j', 'j.id = e.jobId')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['e.type AS type', 'e.at AS at', 'e.changes AS changes', 'j.id AS "jobId"', 'j.title AS title', 'c.name AS company', 'j.region AS region', 'j.family AS family', 'j.level AS level', 'j.url AS url'])
      .where(`e.at > :since AND ${shownSql()}`, { since })
      .orderBy('e.at', 'DESC')
      .limit(limit)
      .getRawMany<{ url: string }>()
      .then((rows) => rows.map((r) => ({ ...r, url: httpUrl(r.url) })));
  }

  // ---- sign-ups ----

  /**
   * Registers (or re-registers) an email and returns a fresh access token.
   * Filters are for the daily email. A re-sign-up replaces them only while the
   * address is not an active subscriber: anyone can type any address, and a
   * subscriber changes filters from the link in their emails.
   */
  async signUp(email: string, company: string, filters: { regions: string[]; families: string[] } = { regions: [], families: [] }): Promise<string> {
    const token = randomBytes(24).toString('base64url');
    // One statement, so two sign-ups with the same email cannot race into a
    // unique-key error. An empty company keeps the one already stored.
    await this.db.query(
      `INSERT INTO signups (email, company, "tokenHash", regions, families) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE SET "tokenHash" = EXCLUDED."tokenHash", company = COALESCE(NULLIF(EXCLUDED.company, ''), signups.company),
         regions = CASE WHEN signups."confirmedAt" IS NULL OR signups."unsubscribedAt" IS NOT NULL THEN EXCLUDED.regions ELSE signups.regions END,
         families = CASE WHEN signups."confirmedAt" IS NULL OR signups."unsubscribedAt" IS NOT NULL THEN EXCLUDED.families ELSE signups.families END`,
      [email.trim().toLowerCase(), company, sha256(token), filters.regions, filters.families],
    );
    return token;
  }

  async isSignedIn(token: string | undefined): Promise<boolean> {
    if (!token || token.length < 16) return false;
    const res = await this.db.getRepository(Signup).update({ tokenHash: sha256(token) }, { lastSeenAt: new Date() });
    return Boolean(res.affected);
  }
}
