import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { CronJob } from 'cron';
import { DataSource, IsNull, MoreThan, Not } from 'typeorm';
import { Company, Job, Signup } from '../entities/index.js';
import { DEFAULT_HIDDEN_FAMILIES } from '../jobs/jobs.service.js';
import { shownSql } from '../pipeline/location.js';
import { jobPath } from '../site/seo.js';
import { confirmEmail, confirmUrl, digestEmail, unsubscribeUrl, type DigestJob, type Email } from './digest.logic.js';
import { MailerService } from './mailer.service.js';

const HOUR = 3_600_000;
/** A second confirmation to the same address waits this long. */
const CONFIRM_RESEND_AFTER = 10 * 60_000;
/** An address that got the daily email this recently is skipped (a restart or a second tick). */
const DIGEST_MIN_GAP = 20 * HOUR;
/** Pause between two sends: providers cap requests per second. */
const SEND_GAP_MS = 600;

export type ConfirmResult = 'sent' | 'already' | 'skipped';

/**
 * Sign-up confirmation (double opt-in) and the daily email: at DIGEST_CRON
 * (12:05 UTC, just after the 12:00 collection) every confirmed, subscribed address gets the jobs created in
 * the last 24 hours. Imported backfills, hidden regions and folded duplicates
 * never appear, as on the site. Nothing is sent on a day with no new jobs.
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
  }

  get enabled(): boolean {
    return this.mailer.enabled;
  }

  // ---- sign-up confirmation ----

  /**
   * After a sign-up: emails the confirmation link unless the address is
   * already confirmed, got one in the last few minutes, or the hourly cap is
   * reached. Never throws: the sign-up itself already succeeded.
   */
  async requestConfirmation(email: string): Promise<ConfirmResult> {
    if (!this.mailer.enabled) return 'skipped';
    try {
      const repo = this.db.getRepository(Signup);
      const signup = await repo.findOneBy({ email: email.trim().toLowerCase() });
      if (!signup) return 'skipped';
      if (signup.confirmedAt && !signup.unsubscribedAt) return 'already';
      const now = Date.now();
      if (signup.confirmSentAt && now - signup.confirmSentAt.getTime() < CONFIRM_RESEND_AFTER) return 'sent';
      const lastHour = await repo.countBy({ confirmSentAt: MoreThan(new Date(now - HOUR)) });
      if (lastHour >= this.config.getOrThrow<number>('CONFIRM_MAX_PER_HOUR')) {
        this.logger.warn('Confirmation cap reached this hour: sign-up stored, no email sent');
        return 'skipped';
      }
      const token = signup.mailToken ?? randomBytes(24).toString('base64url');
      // Claim the send first, so two quick sign-ups cannot both send.
      const claimed = await repo.update(
        { id: signup.id, confirmSentAt: signup.confirmSentAt ?? IsNull() },
        { confirmSentAt: new Date(now), mailToken: token },
      );
      if (!claimed.affected) return 'sent';
      await this.mailer.send(signup.email, confirmEmail(confirmUrl(token)));
      return 'sent';
    } catch (err) {
      this.logger.error(`Confirmation email failed: ${err instanceof Error ? err.message : String(err)}`);
      return 'skipped';
    }
  }

  /** The confirmation link: subscribes the address (again, after an unsubscribe). */
  async confirm(token: string): Promise<boolean> {
    const res = await this.db.getRepository(Signup).createQueryBuilder().update()
      .set({ confirmedAt: () => 'COALESCE(CASE WHEN "unsubscribedAt" IS NULL THEN "confirmedAt" END, now())', unsubscribedAt: null })
      .where('"mailToken" = :token', { token })
      .execute();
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

  /** Open, shown jobs created (not imported) since `since`, newest first. */
  async newJobs(since: Date): Promise<{ jobs: DigestJob[]; companies: number }> {
    const rows = await this.db
      .createQueryBuilder(Job, 'j')
      .innerJoin(Company, 'c', 'c.id = j.companyId')
      .select(['j.id', 'j.title', 'j.location', 'j.region', 'j.remote', 'j.companyId', 'c.name'])
      .where(`j.removedAt IS NULL AND ${shownSql()}`)
      .andWhere('j.family NOT IN (:...hidden)', { hidden: DEFAULT_HIDDEN_FAMILIES })
      .andWhere(`EXISTS (SELECT 1 FROM job_events e WHERE e."jobId" = j.id AND e.type = 'created' AND e.at > :since)`, { since })
      .orderBy('j.firstSeenAt', 'DESC')
      .addOrderBy('j.id')
      .getRawAndEntities();
    const jobs = rows.entities.map((j, i) => {
      const company = (rows.raw[i] as { c_name: string }).c_name;
      return { title: j.title, company, location: j.location, region: j.region, remote: j.remote, path: jobPath({ id: j.id, title: j.title, company }) };
    });
    return { jobs, companies: new Set(rows.entities.map((j) => j.companyId)).size };
  }

  /** The day's email as a function of the recipient's token, or null on a day with no new jobs. */
  private async buildEmail(now: Date): Promise<{ count: number; render: (token: string) => Email } | null> {
    const { jobs, companies } = await this.newJobs(new Date(now.getTime() - 24 * HOUR));
    if (!jobs.length) return null;
    const maxJobs = this.config.getOrThrow<number>('DIGEST_MAX_JOBS');
    return { count: jobs.length, render: (token) => digestEmail({ jobs, companies, maxJobs, now, unsubscribeUrl: unsubscribeUrl(token) }) };
  }

  /** RFC 8058 one-click unsubscribe, which Gmail and Yahoo require of bulk senders. */
  private listHeaders(token: string): Record<string, string> {
    return { 'List-Unsubscribe': `<${unsubscribeUrl(token)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  }

  /** The midday run. Returns how many emails went out. */
  async sendDaily(now = new Date()): Promise<{ sent: number; failed: number; jobs: number }> {
    if (!this.mailer.enabled) return { sent: 0, failed: 0, jobs: 0 };
    if (this.sending) {
      this.logger.warn('Daily email skipped: the previous run is still sending');
      return { sent: 0, failed: 0, jobs: 0 };
    }
    this.sending = true;
    let sent = 0;
    let failed = 0;
    try {
      const day = await this.buildEmail(now);
      if (!day) {
        this.logger.log('Daily email: no new jobs in the last 24 hours, nothing sent');
        return { sent, failed, jobs: 0 };
      }
      const recipients = await this.db.getRepository(Signup).createQueryBuilder('s')
        .where('s.confirmedAt IS NOT NULL AND s.unsubscribedAt IS NULL AND s.mailToken IS NOT NULL')
        .andWhere('(s.lastDigestAt IS NULL OR s.lastDigestAt < :gap)', { gap: new Date(now.getTime() - DIGEST_MIN_GAP) })
        .orderBy('s.createdAt')
        .getMany();
      for (const r of recipients) {
        try {
          await this.mailer.send(r.email, day.render(r.mailToken!), this.listHeaders(r.mailToken!));
          await this.db.getRepository(Signup).update({ id: r.id }, { lastDigestAt: now });
          sent++;
        } catch (err) {
          failed++;
          this.logger.error(`Daily email to one address failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        await sleep(SEND_GAP_MS);
      }
      this.logger.log(`Daily email: ${day.count} new jobs, sent to ${sent}, failed ${failed}`);
      return { sent, failed, jobs: day.count };
    } catch (err) {
      this.logger.error(`Daily email crashed: ${err instanceof Error ? err.stack : String(err)}`);
      return { sent, failed, jobs: 0 };
    } finally {
      this.sending = false;
    }
  }

  /**
   * Today's email to one address, for checking it before real subscribers get
   * it (admin MCP). Works for any address; the unsubscribe link is a dummy
   * unless the address is a sign-up.
   */
  async sendTest(to: string, now = new Date()): Promise<{ sent: boolean; reason?: string; subject?: string }> {
    if (!this.mailer.enabled) return { sent: false, reason: 'SMTP_URL is not set' };
    const signup = await this.db.getRepository(Signup).findOneBy({ email: to.trim().toLowerCase(), mailToken: Not(IsNull()) });
    const token = signup?.mailToken ?? 'test'.padEnd(32, '0');
    const day = await this.buildEmail(now);
    if (!day) return { sent: false, reason: 'No new jobs in the last 24 hours: the real run would send nothing' };
    const email = day.render(token);
    await this.mailer.send(to, { ...email, subject: `[Test] ${email.subject}` }, this.listHeaders(token));
    return { sent: true, subject: email.subject };
  }
}
