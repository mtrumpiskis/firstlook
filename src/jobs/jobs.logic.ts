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

/** Splits "a,b,,c" query values into a clean list. */
export function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((v) => v.trim()).filter(Boolean);
}
