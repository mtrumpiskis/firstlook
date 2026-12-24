import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, MoreThanOrEqual } from 'typeorm';
import { Signup, SiteVisit } from '../entities/index.js';
import { ACTIVE_WINDOW_MS, countryCode, isBot, maltaDay, visitorHash, visitPath, visitSource, VISITORS_MAX_PER_DAY, type VisitDto } from './visits.logic.js';

export interface VisitRequest {
  ip: string;
  userAgent: string | undefined;
  country: string | undefined;
  host: string | undefined;
}

type Top = { name: string; visitors: number }[];

@Injectable()
export class VisitsService {
  /** Today's salt and how many new visitors it has stored. Never written anywhere. */
  private today = { day: '', salt: '', inserted: 0 };

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private saltFor(day: string) {
    if (this.today.day !== day) this.today = { day, salt: randomBytes(32).toString('hex'), inserted: 0 };
    return this.today;
  }

  /** Counts one page view. Bots are ignored; nothing about the person is stored. */
  async record(input: VisitDto, req: VisitRequest, now = new Date()): Promise<void> {
    if (isBot(req.userAgent)) return;
    const day = maltaDay(now);
    const today = this.saltFor(day);
    const visitor = visitorHash(today.salt, req.ip, req.userAgent ?? '');
    if (today.inserted >= VISITORS_MAX_PER_DAY) {
      await this.db.query(`UPDATE site_visits SET pageviews = pageviews + 1, "lastSeenAt" = now() WHERE day = $1 AND visitor = $2`, [day, visitor]);
      return;
    }
    const rows: { inserted: boolean }[] = await this.db.query(
      `INSERT INTO site_visits (day, visitor, country, "entryPath", referrer)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (day, visitor) DO UPDATE SET pageviews = site_visits.pageviews + 1, "lastSeenAt" = now()
       RETURNING (xmax = 0) AS inserted`,
      [day, visitor, countryCode(req.country), visitPath(input.path), visitSource(input.referrer, input.source, req.host)],
    );
    if (rows[0]?.inserted) today.inserted++;
  }

  /** Visitors and page views per Malta day for the last `days` days (today included), plus where they came from. */
  async stats(days: number, now = new Date()) {
    const from = maltaDay(new Date(now.getTime() - (days - 1) * 86_400_000));
    const daily: { day: string; visitors: number; pageviews: number }[] = await this.db.query(
      `SELECT day::text AS day, count(*)::int AS visitors, sum(pageviews)::int AS pageviews
       FROM site_visits WHERE day >= $1 GROUP BY day ORDER BY day`,
      [from],
    );
    const top = (column: 'country' | 'referrer' | 'entryPath'): Promise<Top> =>
      this.db.query(
        `SELECT "${column}" AS name, count(*)::int AS visitors FROM site_visits
         WHERE day >= $1 AND "${column}" <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
        [from],
      );
    const [countries, referrers, entryPages, activeNow, signupsTotal, signupsInPeriod] = await Promise.all([
      top('country'),
      top('referrer'),
      top('entryPath'),
      this.db.getRepository(SiteVisit).countBy({ lastSeenAt: MoreThanOrEqual(new Date(now.getTime() - ACTIVE_WINDOW_MS)) }),
      this.db.getRepository(Signup).count(),
      this.db.getRepository(Signup).countBy({ createdAt: MoreThanOrEqual(new Date(`${from}T00:00:00Z`)) }),
    ]);
    const visitorDays = daily.reduce((n, d) => n + d.visitors, 0);
    const pageviews = daily.reduce((n, d) => n + d.pageviews, 0);
    const todayRow = daily.find((d) => d.day === maltaDay(now));
    return {
      from,
      to: maltaDay(now),
      activeNow,
      today: { visitors: todayRow?.visitors ?? 0, pageviews: todayRow?.pageviews ?? 0 },
      totals: {
        visitorDays,
        pageviews,
        avgDailyVisitors: Math.round(visitorDays / days),
        pagesPerVisitor: visitorDays ? Math.round((pageviews / visitorDays) * 10) / 10 : 0,
      },
      signups: { total: signupsTotal, inPeriod: signupsInPeriod },
      daily,
      topCountries: countries,
      topReferrers: referrers,
      topEntryPages: entryPages,
    };
  }
}
