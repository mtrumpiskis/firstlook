import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { CronJob } from 'cron';
import { DataSource, IsNull, MoreThan, Not } from 'typeorm';
import { Company, Job, Signup } from '../entities/index.js';
import { shownSql } from '../pipeline/location.js';
import { jobPath } from '../site/seo.js';
import { confirmEmail, confirmUrl, digestEmail, preferencesUrl, unsubscribeUrl, type DigestJob } from './digest.logic.js';
import { matchesFilters, type DigestFilters } from './filters.js';
import { MailerService } from './mailer.service.js';

const HOUR = 3_600_000;
/** A second confirmation to the same address waits this long. */
const CONFIRM_RESEND_AFTER = 10 * 60_000;
/** An address that got the daily email this recently is skipped (a restart or a second tick). */
const DIGEST_MIN_GAP = 20 * HOUR;
/** Pause between two sends: providers cap requests per second. */
const SEND_GAP_MS = 600;
/** How often sign-ups that got no confirmation (hourly cap, failed send) are retried. */
const CONFIRM_RETRY_CRON = '*/10 * * * *';
/** Sign-ups older than this never get a late confirmation: they would not remember signing up. */
const CONFIRM_RETRY_MAX_AGE = 48 * HOUR;

export type ConfirmResult = 'sent' | 'already' | 'skipped';

/**
 * Sign-up confirmation (double opt-in) and the daily email: at DIGEST_CRON
 * (12:05 UTC, just after the 12:00 collection) every confirmed, subscribed
 * address gets the jobs created in the last 24 hours that match its filters
 * (regions, families). Imported backfills, hidden regions and folded
 * duplicates never appear, as on the site. No matching jobs, no email.
 */
@Injectable()
export class DigestService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DigestService.name);
  private sending = false;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly mailer: MailerService,
    private readonly registry: SchedulerRegistry,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    const cron = this.config.getOrThrow<string>('DIGEST_CRON');
    const job = CronJob.from({ cronTime: cron, timeZone: 'UTC', onTick: () => void this.sendDaily() });
    this.registry.addCronJob('digest', job);
    job.start();
    this.logger.log(`Daily email scheduled: "${cron}" (UTC)${this.mailer.enabled ? '' : ', but SMTP_URL is not set'}`);
    const retry = CronJob.from({ cronTime: CONFIRM_RETRY_CRON, timeZone: 'UTC', onTick: () => void this.retryConfirmations() });
    this.registry.addCronJob('confirm-retry', retry);
    retry.start();
  }

  get enabled(): boolean {
    return this.mailer.enabled;
  }

  // ---- sign-up confirmation ----

  /**
   * After a sign-up: emails the confirmation link unless the address is
   * already confirmed or got one in the last few minutes. Over the hourly cap
   * or on a failed send, `retryConfirmations` sends it later. Never throws:
   * the sign-up itself already succeeded.
   */
  async requestConfirmation(email: string): Promise<ConfirmResult> {
    if (!this.mailer.enabled) return 'skipped';
    try {
      const repo = this.db.getRepository(Signup);
      const signup = await repo.findOneBy({ email: email.trim().toLowerCase() });
      if (!signup) return 'skipped';
      if (signup.confirmedAt && !signup.unsubscribedAt) return 'already';
      if (signup.confirmSentAt && Date.now() - signup.confirmSentAt.getTime() < CONFIRM_RESEND_AFTER) return 'sent';
      return await this.sendConfirmation(signup);
    } catch (err) {
      this.logger.error(`Confirmation email failed: ${err instanceof Error ? err.message : String(err)}`);
      return 'skipped';
    }
  }

  /**
   * Emails one sign-up its confirmation link, within the hourly cap. The send
   * is claimed first (two quick sign-ups cannot both send) and released when
   * it fails, so `retryConfirmations` picks it up again.
   */
  private async sendConfirmation(signup: Signup): Promise<ConfirmResult> {
    const repo = this.db.getRepository(Signup);
    const now = Date.now();
    const lastHour = await repo.countBy({ confirmSentAt: MoreThan(new Date(now - HOUR)) });
    if (lastHour >= this.config.getOrThrow<number>('CONFIRM_MAX_PER_HOUR')) {
      this.logger.warn('Confirmation cap reached this hour: sign-up stored, retried within 10 minutes');
      return 'skipped';
    }
    const token = signup.mailToken ?? randomBytes(24).toString('base64url');
    const previous = signup.confirmSentAt;
    const claimed = await repo.update(
      { id: signup.id, confirmSentAt: previous ?? IsNull() },
      { confirmSentAt: new Date(now), mailToken: token },
    );
    if (!claimed.affected) return 'sent';
    try {
      await this.mailer.send(signup.email, confirmEmail(confirmUrl(token), { regions: signup.regions, families: signup.families }));
    } catch (err) {
      await repo.update({ id: signup.id }, { confirmSentAt: previous });
      throw err;
    }
    return 'sent';
  }

  /**
   * Every 10 minutes: sign-ups from the last 48 hours that never got a
   * confirmation (the hourly cap was reached, or the send failed), oldest
   * first, as far as the cap allows. Returns how many went out.
   */
  async retryConfirmations(now = new Date()): Promise<number> {
    if (!this.mailer.enabled) return 0;
    let sent = 0;
    try {
      const pending = await this.db.getRepository(Signup).createQueryBuilder('s')
        .where('s.confirmSentAt IS NULL AND s.confirmedAt IS NULL AND s.unsubscribedAt IS NULL')
        .andWhere('s.createdAt > :since', { since: new Date(now.getTime() - CONFIRM_RETRY_MAX_AGE) })
        .orderBy('s.createdAt')
        .limit(this.config.getOrThrow<number>('CONFIRM_MAX_PER_HOUR'))
        .getMany();
      for (const signup of pending) {
        try {
          const result = await this.sendConfirmation(signup);
          if (result === 'skipped') break; // cap reached: the next tick continues
          sent++;
        } catch (err) {
          // Provider trouble: stop here rather than hammer it; the next tick tries again.
          this.logger.error(`Confirmation retry failed: ${err instanceof Error ? err.message : String(err)}`);
          break;
        }
        await sleep(SEND_GAP_MS);
      }
      if (pending.length) this.logger.log(`Confirmation retry: ${sent} of ${pending.length} waiting sign-ups emailed`);
    } catch (err) {
      this.logger.error(`Confirmation retry crashed: ${err instanceof Error ? err.stack : String(err)}`);
    }
    return sent;
  }

  /** The confirmation link: subscribes the address (again, after an unsubscribe). */
  async confirm(token: string): Promise<boolean> {
    const res = await this.db.getRepository(Signup).createQueryBuilder().update()
      .set({ confirmedAt: () => 'COALESCE(CASE WHEN "unsubscribedAt" IS NULL THEN "confirmedAt" END, now())', unsubscribedAt: null })
      .where('"mailToken" = :token', { token })
      .execute();
    return Boolean(res.affected);
  }

  /** The filters behind a mail token, or null for an unknown token. */
  async filtersFor(token: string): Promise<DigestFilters | null> {
    const s = await this.db.getRepository(Signup).findOne({ where: { mailToken: token }, select: { id: true, regions: true, families: true } });
    return s ? { regions: s.regions, families: s.families } : null;
  }

  /** The "Change filters" page. Already cleaned by the caller. */
  async setFilters(token: string, filters: DigestFilters): Promise<boolean> {
    const res = await this.db.getRepository(Signup).update({ mailToken: token }, { regions: filters.regions, families: filters.families });
    return Boolean(res.affected);
  }

  /** The unsubscribe link and the one-click List-Unsubscribe POST. */
  async unsubscribe(token: string): Promise<boolean> {
    const res = await this.db.getRepository(Signup).createQueryBuilder().update()
      .set({ unsubscribedAt: () => 'COALESCE("unsubscribedAt", now())' })
      .where('"mailToken" = :token', { token })
      .execute();
    return Boolean(res.affected);
  }

  // ---- daily email ----

  /** Open, shown jobs created (not imported) since `since`, newest first, every family (filters pick). */
  async newJobs(since: Date): Promise<DigestJob[]> {
    const rows = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j.id', 'j.title', 'j.location', 'j.region', 'j.remote', 'j.family', 'j.firstSeenAt', 'c.name'])
      .where(`j.removedAt IS NULL AND ${shownSql()}`)
      .andWhere(`EXISTS (SELECT 1 FROM job_events e WHERE e."jobId" = j.id AND e.type = 'created' AND e.at > :since)`, { since })
      .orderBy('j.firstSeenAt', 'DESC')
      .addOrderBy('j.id')
      .getRawAndEntities();
    return rows.entities.map((j, i) => {
      const company = (rows.raw[i] as { c_name: string }).c_name;
      return { title: j.title, company, location: j.location, region: j.region, remote: j.remote, family: j.family, firstSeenAt: j.firstSeenAt, path: jobPath({ id: j.id, title: j.title, company }) };
    });
  }

  /** One subscriber's jobs and the email for them, or null when nothing matches. */
  private emailFor(all: DigestJob[], s: Pick<Signup, 'mailToken' | 'regions' | 'families'>, now: Date) {
    const filters = { regions: s.regions, families: s.families };
    const jobs = all.filter((j) => matchesFilters(j, filters));
    if (!jobs.length) return null;
    const token = s.mailToken!;
    return digestEmail({ jobs, filters, now, unsubscribeUrl: unsubscribeUrl(token), preferencesUrl: preferencesUrl(token) });
  }

  /** RFC 8058 one-click unsubscribe, which Gmail and Yahoo require of bulk senders. */
  private listHeaders(token: string): Record<string, string> {
    return { 'List-Unsubscribe': `<${unsubscribeUrl(token)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  }

  /** The midday run. Returns how many emails went out. */
  async sendDaily(now = new Date()): Promise<{ sent: number; failed: number; nothingNew: number; jobs: number }> {
    if (!this.mailer.enabled) return { sent: 0, failed: 0, nothingNew: 0, jobs: 0 };
    if (this.sending) {
      this.logger.warn('Daily email skipped: the previous run is still sending');
      return { sent: 0, failed: 0, nothingNew: 0, jobs: 0 };
    }
    this.sending = true;
    let sent = 0;
    let failed = 0;
    let nothingNew = 0;
    try {
      const all = await this.newJobs(new Date(now.getTime() - 24 * HOUR));
      if (!all.length) {
        this.logger.log('Daily email: no new jobs in the last 24 hours, nothing sent');
        return { sent, failed, nothingNew, jobs: 0 };
      }
      const recipients = await this.db.getRepository(Signup).createQueryBuilder('s')
        .where('s.confirmedAt IS NOT NULL AND s.unsubscribedAt IS NULL AND s.mailToken IS NOT NULL')
        .andWhere('(s.lastDigestAt IS NULL OR s.lastDigestAt < :gap)', { gap: new Date(now.getTime() - DIGEST_MIN_GAP) })
        .orderBy('s.createdAt')
        .getMany();
      for (const r of recipients) {
        const email = this.emailFor(all, r, now);
        if (!email) { nothingNew++; continue; }
        try {
          await this.mailer.send(r.email, email, this.listHeaders(r.mailToken!));
          await this.db.getRepository(Signup).update({ id: r.id }, { lastDigestAt: now });
          sent++;
        } catch (err) {
          failed++;
          this.logger.error(`Daily email to one address failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        await sleep(SEND_GAP_MS);
      }
      this.logger.log(`Daily email: ${all.length} new jobs, sent to ${sent}, nothing matching for ${nothingNew}, failed ${failed}`);
      return { sent, failed, nothingNew, jobs: all.length };
    } catch (err) {
      this.logger.error(`Daily email crashed: ${err instanceof Error ? err.stack : String(err)}`);
      return { sent, failed, nothingNew, jobs: 0 };
    } finally {
      this.sending = false;
    }
  }

  /**
   * Today's email to one address, for checking it before real subscribers get
   * it (admin MCP). Works for any address: a sign-up gets its own filters and
   * links, anyone else the unfiltered email with dummy links.
   */
  async sendTest(to: string, now = new Date()): Promise<{ sent: boolean; reason?: string; subject?: string }> {
    if (!this.mailer.enabled) return { sent: false, reason: 'SMTP_URL is not set' };
    const signup = await this.db.getRepository(Signup).findOneBy({ email: to.trim().toLowerCase(), mailToken: Not(IsNull()) });
    const token = signup?.mailToken ?? 'test'.padEnd(32, '0');
    const all = await this.newJobs(new Date(now.getTime() - 24 * HOUR));
    const email = this.emailFor(all, signup ?? { mailToken: token, regions: [], families: [] }, now);
    if (!email) return { sent: false, reason: 'No matching new jobs in the last 24 hours: the real run would send nothing' };
    await this.mailer.send(to, { ...email, subject: `[Test] ${email.subject}` }, this.listHeaders(token));
    return { sent: true, subject: email.subject };
  }
}
