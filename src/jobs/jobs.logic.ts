// Pure helpers for the public job list, kept apart from the database code so
// specs can cover them.

export const STATUS_WINDOW_DAYS = 14;
export type DisplayStatus = 'New' | 'Changed' | 'Reposted' | 'Open';

/** What the card shows: the last event, if it happened recently. */
export function displayStatus(lastEventType: string, lastEventAt: Date, now: Date): DisplayStatus {
  const recent = now.getTime() - lastEventAt.getTime() < STATUS_WINDOW_DAYS * 86_400_000;
  if (!recent) return 'Open';
  if (lastEventType === 'created') return 'New';
  if (lastEventType === 'changed') return 'Changed';
  if (lastEventType === 'reposted') return 'Reposted';
  return 'Open';
}

export type LinkedinState = 'unknown' | 'not_yet' | 'seen';

/** Only claim "Not on LinkedIn" when a job-board check actually ran. */
export function linkedinState(checkedAt: Date | null, seenAt: Date | null): LinkedinState {
  if (seenAt) return 'seen';
  if (checkedAt) return 'not_yet';
  return 'unknown';
}

/** Midnight in Malta for the day containing `now`, as a UTC instant. */
export function maltaMidnight(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Malta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const sinceMidnightMs = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 + now.getMilliseconds();
  return new Date(now.getTime() - sinceMidnightMs);
}

/**
 * A feed's job URL when it is a web page, else ''. Ingestion already refuses
 * anything else; this covers rows stored before it did.
 */
export function httpUrl(url: string | null | undefined): string {
  return url && /^https?:\/\//i.test(url) ? url : '';
}

/** Splits "a,b,,c" query values into a clean list. */
export function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((v) => v.trim()).filter(Boolean);
}

export interface HistoryEntry {
  at: string;
  /** imported | created | changed | reposted | removed */
  type: string;
  /** Plain-English lines for a "changed" event, e.g. "Title: A → B". */
  changes: string[];
}

const FIELD_LABELS: Record<string, string> = { title: 'Title', region: 'Location', remote: 'Remote', department: 'Department', level: 'Level' };

function show(v: unknown): string {
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (v === null || v === undefined || v === '') return '(none)';
  return typeof v === 'object' ? JSON.stringify(v) : String(v as string | number);
}

/** A job event as the detail modal shows it. `changes` holds [before, after] per tracked field. */
export function historyEntry(type: string, at: Date, changes: Record<string, unknown> | null): HistoryEntry {
  const lines = Object.entries(changes ?? {})
    .filter((entry): entry is [string, [unknown, unknown]] => Array.isArray(entry[1]) && entry[1].length === 2)
    .map(([field, [before, after]]) => `${FIELD_LABELS[field] ?? field}: ${show(before)} → ${show(after)}`);
  return { at: at.toISOString(), type, changes: lines };
}

/** A role first posted this many days ago or more is flagged as old. */
export const OLD_AFTER_DAYS = 90;
export const VERY_OLD_AFTER_DAYS = 365;
export type JobAge = 'recent' | 'old' | 'very-old';

/**
 * How old the role is, from `openSince`: the earliest moment it is known to
 * have been listed (a lower bound, so "90+ days old" is always true).
 */
export function jobAge(openSince: Date, now: Date): JobAge {
  const days = (now.getTime() - openSince.getTime()) / 86_400_000;
  if (days >= VERY_OLD_AFTER_DAYS) return 'very-old';
  if (days >= OLD_AFTER_DAYS) return 'old';
  return 'recent';
}

/**
 * Which date the card can honestly print. `seen`: firstSeenAt is when we
 * spotted the job ("first seen 2 days ago"). `posted`: the role is older than
 * our sighting, either because a backfill dated it from the employer's posting
 * date (firstSeenAt was set to postedAt) or because it is a repost of a role
 * listed earlier; the card then says "posted 14 months ago" from openSince.
 */
export function dateKind(firstSeenAt: Date, postedAt: Date | null, openSince: Date): 'seen' | 'posted' {
  if (postedAt && postedAt.getTime() === firstSeenAt.getTime()) return 'posted';
  return openSince.getTime() < firstSeenAt.getTime() - 60_000 ? 'posted' : 'seen';
}

/**
 * Feed order: newest first, but one employer's batch must not fill a page
 * (a source's hourly run or first collection lands dozens of roles at once).
 * Each job is sorted by an "effective" first-seen time: its company's 2nd
 * newest role in the list counts MIX_COMPANY_STEP_HOURS older, the 3rd twice
 * that, and so on; plus up to MIX_JITTER_HOURS of seeded noise so equal-time
 * roles shuffle. The seed is the UTC hour, so offset pages stay consistent
 * between requests (the list already shifts every hourly run).
 */
export const MIX_COMPANY_STEP_HOURS = 6;
export const MIX_JITTER_HOURS = 12;

export const mixSeed = (now: Date) => now.toISOString().slice(0, 13);

/** ORDER BY expression (ascending) for table alias `j`; needs :mixSeed, :mixStep, :mixJitter. */
export const MIXED_ORDER_SQL =
  `EXTRACT(EPOCH FROM j.firstSeenAt)`
  + ` - (ROW_NUMBER() OVER (PARTITION BY j.companyId ORDER BY j.firstSeenAt DESC, j.id) - 1) * :mixStep`
  + ` - (abs(hashtext(j.id::text || :mixSeed)::bigint) / 2147483648.0) * :mixJitter`;

export const mixedOrderParams = (now: Date) => ({
  mixSeed: mixSeed(now),
  mixStep: MIX_COMPANY_STEP_HOURS * 3600,
  mixJitter: MIX_JITTER_HOURS * 3600,
});
