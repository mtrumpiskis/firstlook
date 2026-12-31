// All TypeORM entities. Relations are plain id columns joined explicitly in
// queries: no relation decorators, which avoids ESM circular-import traps.
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** An employer on the watchlist: iGaming, or fintech/crypto for its compliance jobs only (pipeline/sectors.ts). */
@Entity('companies')
export class Company {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Index({ unique: true }) @Column({ type: 'text' }) slug: string;
  /** operator | supplier | platform | affiliate | payments | recruiter | fintech | crypto | other */
  @Column({ type: 'text', default: 'other' }) segment: string;
  @Column({ type: 'text', array: true, default: '{}' }) hubs: string[];
  /** Website domain (no scheme), used to find the company's logo. Null shows initials. */
  @Column({ type: 'text', nullable: true }) domain: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

/** One place a company publishes jobs: a hiring-software feed or a page. */
@Entity('sources')
@Index(['kind', 'key'], { unique: true })
export class Source {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) companyId: string;
  /** Adapter name: greenhouse, lever, ashby, smartrecruiters, ... */
  @Column({ type: 'text' }) kind: string;
  /** The board slug or id the adapter needs. */
  @Column({ type: 'text' }) key: string;
  @Column({ type: 'boolean', default: true }) enabled: boolean;
  @Column({ type: 'timestamptz', nullable: true }) lastRunAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) lastOkAt: Date | null;
  @Column({ type: 'int', nullable: true }) lastJobCount: number | null;
  @Column({ type: 'text', nullable: true }) lastError: string | null;
  @Column({ type: 'int', default: 0 }) consecutiveFailures: number;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

/**
 * A raw response, gzipped. Stored only when its content hash differs from
 * the source's previous snapshot, so the table is the full history of
 * distinct states without hourly duplicates. Never edited or deleted.
 */
@Entity('snapshots')
export class Snapshot {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Index() @Column({ type: 'uuid' }) sourceId: string;
  @Column({ type: 'timestamptz' }) fetchedAt: Date;
  @Column({ type: 'text' }) contentHash: string;
  @Column({ type: 'bytea' }) body: Buffer;
  @Column({ type: 'int' }) jobCount: number;
}

@Entity('jobs')
@Index(['sourceId', 'externalId'], { unique: true })
export class Job {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ type: 'uuid' }) companyId: string;
  @Column({ type: 'uuid' }) sourceId: string;
  @Column({ type: 'text' }) externalId: string;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'text', default: '' }) location: string;
  @Index() @Column({ type: 'text', default: 'Other' }) region: string;
  @Column({ type: 'boolean', default: false }) remote: boolean;
  @Column({ type: 'text', default: '' }) department: string;
  @Index() @Column({ type: 'text', default: 'Other' }) family: string;
  @Column({ type: 'text', default: 'Mid' }) level: string;
  /** Spoken languages the job asks for (title + AI summary; see pipeline/languages.ts). */
  @Column({ type: 'text', array: true, default: () => "'{}'" }) languages: string[];
  /** The hiring system's own work-arrangement / employment-type fields, as published ('' when it has none). */
  @Column({ type: 'text', default: '' }) feedWorkplace: string;
  @Column({ type: 'text', default: '' }) feedEmployment: string;
  /** onsite | hybrid | remote, or null when unknown (feed + title + AI summary; see pipeline/worktype.ts). */
  @Column({ type: 'text', nullable: true }) workplace: string | null;
  /** full-time | part-time | contract | internship, or null when unknown. */
  @Column({ type: 'text', nullable: true }) employment: string | null;
  @Column({ type: 'text' }) url: string;
  @Column({ type: 'timestamptz', nullable: true }) postedAt: Date | null;
  @Index() @Column({ type: 'timestamptz' }) firstSeenAt: Date;
  /**
   * Earliest moment this role is known to have been listed: the employer's
   * posting date when given and earlier, carried over from the closed job a
   * repost replaces. A lower bound, never later than the truth; drives the
   * "90+ days old" flags. Unlike firstSeenAt it does not restart on a repost.
   */
  @Index() @Column({ type: 'timestamptz' }) openSince: Date;
  @Column({ type: 'timestamptz' }) lastSeenAt: Date;
  @Index() @Column({ type: 'timestamptz', nullable: true }) removedAt: Date | null;
  /** imported (first collection of a source) | created | changed | reposted | removed */
  @Column({ type: 'text', default: 'created' }) lastEventType: string;
  @Column({ type: 'timestamptz' }) lastEventAt: Date;
  /** Normalised title + company + region, used to spot reposts. */
  @Index() @Column({ type: 'text' }) fingerprint: string;
  /** Set when a job-board check ran for this job; null = not checked yet. */
  @Column({ type: 'timestamptz', nullable: true }) linkedinCheckedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) linkedinSeenAt: Date | null;
  /** Dropped by an admin: never served. */
  @Column({ type: 'boolean', default: false }) hidden: boolean;
  /**
   * Another open job of this employer for the same role (same title, region
   * and department): this one is folded into it on the site. Recomputed after
   * every run (`PipelineService.regroup`).
   */
  @Index() @Column({ type: 'uuid', nullable: true }) groupedInto: string | null;
  /** An admin fixed family/level/region by hand: the classifier leaves them. */
  @Column({ type: 'boolean', default: false }) manualOverride: boolean;
}

/** Every distinct set of fields a job has had. */
@Entity('job_versions')
export class JobVersion {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Index() @Column({ type: 'uuid' }) jobId: string;
  @Column({ type: 'timestamptz' }) seenAt: Date;
  @Column({ type: 'jsonb' }) fields: Record<string, unknown>;
}

/** imported | created | changed | reposted | removed, with what changed. */
@Entity('job_events')
export class JobEvent {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Index() @Column({ type: 'uuid' }) jobId: string;
  @Column({ type: 'text' }) type: string;
  @Index() @Column({ type: 'timestamptz' }) at: Date;
  @Column({ type: 'jsonb', nullable: true }) changes: Record<string, unknown> | null;
}

/** A visitor who signed up to see every job. Only the token's hash is kept. */
@Entity('signups')
export class Signup {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'text' }) email: string;
  @Column({ type: 'text', default: '' }) company: string;
  @Index() @Column({ type: 'text' }) tokenHash: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) lastSeenAt: Date | null;
  /** Random, for the confirm and unsubscribe links in emails (not a login). */
  @Index({ unique: true }) @Column({ type: 'text', nullable: true }) mailToken: string | null;
  /** Set when the address clicked the confirmation link: only then does the daily email go out. */
  @Column({ type: 'timestamptz', nullable: true }) confirmedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) confirmSentAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) unsubscribedAt: Date | null;
  /** Daily email filters: regions (countries, Remote) and role families. Empty = all. */
  @Column({ type: 'text', array: true, default: () => "'{}'" }) regions: string[];
  @Column({ type: 'text', array: true, default: () => "'{}'" }) families: string[];
  /** The last daily email sent to this address (guards against sending twice). */
  @Column({ type: 'timestamptz', nullable: true }) lastDigestAt: Date | null;
}

/** Per-agency key for the read-only agency MCP tools. Hash only. */
@Entity('api_keys')
export class ApiKey {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) agencyName: string;
  @Index({ unique: true }) @Column({ type: 'text' }) keyHash: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) revokedAt: Date | null;
}

/**
 * The employer's description of a job, read once when someone first opens it,
 * and the AI summary of it shown in the job modal.
 */
@Entity('job_summaries')
export class JobSummary {
  @PrimaryColumn({ type: 'uuid' }) jobId: string;
  @Column({ type: 'text' }) description: string;
  @Column({ type: 'jsonb' }) summary: Record<string, unknown>;
  @Column({ type: 'text' }) model: string;
  @Column({ type: 'int', default: 0 }) inputTokens: number;
  @Column({ type: 'int', default: 0 }) outputTokens: number;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

/**
 * The employer's full description of a job, fetched from its hiring system in
 * the background after each collection (and on first view). A null description
 * records a failed or empty fetch; it is retried a few times, then left.
 */
@Entity('job_descriptions')
export class JobDescription {
  @PrimaryColumn({ type: 'uuid' }) jobId: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ type: 'int', default: 1 }) attempts: number;
  @Column({ type: 'timestamptz' }) fetchedAt: Date;
}

/**
 * A company's cached logo, fetched from its own site on first request. A row
 * with a null body records a failed lookup so it is not retried on every view.
 */
@Entity('company_logos')
export class CompanyLogo {
  @PrimaryColumn({ type: 'uuid' }) companyId: string;
  /** The domain the logo was fetched for; a different company.domain means refetch. */
  @Column({ type: 'text' }) domain: string;
  @Column({ type: 'text', nullable: true }) contentType: string | null;
  @Column({ type: 'bytea', nullable: true }) body: Buffer | null;
  @Column({ type: 'text', nullable: true }) sourceUrl: string | null;
  @Column({ type: 'timestamptz' }) fetchedAt: Date;
}

/**
 * A message sent from the website's contact form. Read with the admin MCP
 * tools; handledAt is set once someone has dealt with it.
 */
@Entity('contact_messages')
export class ContactMessage {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text', default: '' }) name: string;
  @Column({ type: 'text' }) email: string;
  /** company | job | mcp | other */
  @Column({ type: 'text' }) topic: string;
  @Column({ type: 'text' }) message: string;
  /** The page the form was opened on, e.g. /about. */
  @Column({ type: 'text', default: '' }) page: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) handledAt: Date | null;
}

/**
 * One visitor on one Malta day (see src/visits). The visitor is a hash of IP
 * and browser with a salt kept only in memory for that day: no IP, no cookie,
 * and no way to follow a person across days.
 */
@Entity('site_visits')
export class SiteVisit {
  @PrimaryColumn({ type: 'date' }) day: string;
  @PrimaryColumn({ type: 'text' }) visitor: string;
  /** Two-letter country from Cloudflare, or ''. */
  @Column({ type: 'text', default: '' }) country: string;
  /** The first page of the day, e.g. /igaming-jobs/malta. */
  @Column({ type: 'text', default: '' }) entryPath: string;
  /** The other site that sent them (host only), or '' for direct. */
  @Column({ type: 'text', default: '' }) referrer: string;
  @Column({ type: 'int', default: 1 }) pageviews: number;
  @CreateDateColumn({ type: 'timestamptz' }) firstSeenAt: Date;
  @Index() @Column({ type: 'timestamptz', default: () => 'now()' }) lastSeenAt: Date;
}

export const ENTITIES = [
  Company,
  Source,
  Snapshot,
  Job,
  JobVersion,
  JobEvent,
  Signup,
  ApiKey,
  JobSummary,
  JobDescription,
  CompanyLogo,
  ContactMessage,
  SiteVisit,
];
