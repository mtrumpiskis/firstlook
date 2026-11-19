// Hiring activity of one employer: plain facts from what we watched on its
// own careers page, never a verdict on why it posts. Pure: the query lives in
// JobsService.hiringActivity. Figures that need history stay null until we
// have watched long enough, like the LinkedIn pill ("never fake a signal").

/** Opened/closed/repost counts appear after this much watching. */
export const HIRING_MIN_WATCH_DAYS = 60;
/** The median time to close needs this many closed roles with a known start. */
export const HIRING_MIN_CLOSED = 10;
/** Counts cover at most this many recent days. */
export const HIRING_WINDOW_DAYS = 90;
/** The only label, and a positive one: "Usually closes roles within 6 weeks". */
export const FAST_CLOSE_DAYS = 42;

/** What the database returns for one employer (Europe-shown jobs only). */
export interface HiringCounts {
  /** When its first enabled source was added; null = not watched. */
  watchedSince: Date | null;
  openNow: number;
  /** Open roles first posted 90+ / 365+ days ago (from openSince, a lower bound). */
  openOver90Days: number;
  openOverAYear: number;
  /** In the window: roles that appeared new (not backfilled, not reposts). */
  opened: number;
  closed: number;
  /** Roles reposted (closed and posted again) in the window. */
  reposts: number;
  /** Median days closed roles had been up, over roles whose start we know. */
  medianDaysToClose: number | null;
  closedWithKnownStart: number;
}

export interface HiringActivity {
  watchedSince: string | null;
  watchedDays: number;
  /** The period opened/closed/reposts cover: min(90, watchedDays). */
  windowDays: number;
  openNow: number;
  openOver90Days: number;
  openOverAYear: number;
  /** null until watched HIRING_MIN_WATCH_DAYS days. */
  opened: number | null;
  closed: number | null;
  reposts: number | null;
  /** null until HIRING_MIN_CLOSED closed roles with a known start. */
  medianDaysToClose: number | null;
  closedSample: number;
  /** "closes-fast" when the median is within FAST_CLOSE_DAYS; never a negative label. */
  label: 'closes-fast' | null;
  /** When the history figures switch on, if they are still hidden. */
  historyFrom: string | null;
}

export function hiringActivity(c: HiringCounts, now: Date): HiringActivity {
  const watchedDays = c.watchedSince ? Math.max(0, Math.floor((now.getTime() - c.watchedSince.getTime()) / 86_400_000)) : 0;
  const enoughWatch = watchedDays >= HIRING_MIN_WATCH_DAYS;
  const median = enoughWatch && c.medianDaysToClose !== null && c.closedWithKnownStart >= HIRING_MIN_CLOSED ? Math.round(c.medianDaysToClose) : null;
  return {
    watchedSince: c.watchedSince?.toISOString() ?? null,
    watchedDays,
    windowDays: Math.min(HIRING_WINDOW_DAYS, watchedDays),
    openNow: c.openNow,
    openOver90Days: c.openOver90Days,
    openOverAYear: c.openOverAYear,
    opened: enoughWatch ? c.opened : null,
    closed: enoughWatch ? c.closed : null,
    reposts: enoughWatch ? c.reposts : null,
    medianDaysToClose: median,
    closedSample: c.closedWithKnownStart,
    label: median !== null && median <= FAST_CLOSE_DAYS ? 'closes-fast' : null,
    historyFrom: c.watchedSince && !enoughWatch ? new Date(c.watchedSince.getTime() + HIRING_MIN_WATCH_DAYS * 86_400_000).toISOString() : null,
  };
}
