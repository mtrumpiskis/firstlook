// The daily email and the sign-up confirmation: pure templates over escaped
// values. Job titles, companies and locations come from third-party feeds, so
// every one goes through `e()` in the HTML part. Layout is tables with inline
// styles (Outlook ignores flexbox, Gmail drops <style>); design source: the
// "Email" page of the Firstlook Brand canvas (E1, E2).
import { escapeHtml as e, landingPath, regionFacet, slugify, SITE_URL } from '../site/seo.js';
import { areaText, describeFilters, whereText, type DigestFilters } from './filters.js';

export interface DigestJob {
  title: string;
  company: string;
  location: string;
  region: string;
  remote: boolean;
  family: string;
  firstSeenAt: Date;
  /** The job's page on the site, e.g. /jobs/acme-croupier-1a2b3c4d. */
  path: string;
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

/** Roles listed per region when the email covers several regions. */
export const PER_REGION = 5;
/** Roles listed when it covers one region only (a filtered subscriber). */
export const SINGLE_REGION_MAX = 30;
/** Regions with their own section; the rest share one "N more in …" line. */
export const MAX_SECTIONS = 3;

/** Regions pinned to the top of the email, in this order; the rest follow by size. */
const PINNED_REGIONS = ['Malta', 'Remote'];

export interface RegionGroup {
  region: string;
  /** Every new job in the region. */
  total: number;
  /** The ones the email lists. */
  jobs: DigestJob[];
  /** The region's landing page, or the home page. */
  href: string;
}

const regionHref = (region: string) => {
  const facet = regionFacet(region);
  return SITE_URL + (facet ? landingPath(undefined, facet) : '/');
};

/**
 * Jobs by region: Malta, then Remote, then the others by number of new roles.
 * Input order is kept inside a region (newest first from the query).
 */
export function groupByRegion(jobs: DigestJob[]): RegionGroup[] {
  const byRegion = new Map<string, DigestJob[]>();
  for (const job of jobs) byRegion.set(job.region, [...(byRegion.get(job.region) ?? []), job]);
  const rank = (r: string) => (PINNED_REGIONS.includes(r) ? PINNED_REGIONS.indexOf(r) : PINNED_REGIONS.length);
  const regions = [...byRegion.entries()].sort(
    ([a, ja], [b, jb]) => rank(a) - rank(b) || jb.length - ja.length || a.localeCompare(b),
  );
  const perRegion = regions.length === 1 ? SINGLE_REGION_MAX : PER_REGION;
  return regions.map(([region, list]) => ({ region, total: list.length, jobs: list.slice(0, perRegion), href: regionHref(region) }));
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** "Spain", "Spain and Cyprus", "Spain, Cyprus and Bulgaria". */
const andList = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** Where the role is (the company is shown separately). No level: classify.ts defaults untagged titles to Mid. */
function where(job: DigestJob): string {
  return job.location || job.region;
}

/** A Remote tag, unless the place already says so. */
const remoteTag = (job: DigestJob) => job.remote && job.region !== 'Remote' && !/remote/i.test(job.location);

/** When we first saw the role, UTC: "09:14" on the day of sending, else "Mon 21:40". */
export function seenLabel(seen: Date, now: Date): string {
  const time = seen.toISOString().slice(11, 16);
  if (seen.toISOString().slice(0, 10) === now.toISOString().slice(0, 10)) return time;
  return `${seen.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${time}`;
}

/** "TUE 1 DEC" */
const dateLabel = (d: Date) =>
  d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '').toUpperCase();

/** "6 new Tech jobs in Malta", "3 new remote iGaming jobs", "40 new iGaming jobs". */
export function headline(count: number, f: DigestFilters): string {
  const place = whereText(f);
  const area = areaText(f);
  if (place === 'remote') return `${plural(count, `new remote ${area} job`, `new remote ${area} jobs`)}`;
  return `${plural(count, `new ${area} job`, `new ${area} jobs`)}${place ? ` ${place}` : ''}`;
}

// ---- layout ----

const NAVY = '#0F1F3D';
const SUNRISE = '#FF6B35';
const SKY = '#DCE6F5';
const SLATE = '#5B6478';
const PAPER = '#F7F8FB';
const LINE = '#E3E8F0';
const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const HEAD = `Sora, ${FONT}`;
const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function shell(preheader: string, rightLabel: string, body: string, footer: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>firstlook</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:16px;border-collapse:separate;">
<tr><td style="background:${NAVY};border-radius:16px 16px 0 0;padding:18px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><a href="${SITE_URL}/" style="text-decoration:none;"><img src="${SITE_URL}/apple-touch-icon.png" width="32" height="32" alt="" style="display:inline-block;vertical-align:middle;border-radius:8px;border:0;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-family:${HEAD};font-size:20px;font-weight:600;letter-spacing:-0.5px;color:#ffffff;">firstlook</span></a></td>
<td align="right" style="vertical-align:middle;font-family:${MONO};font-size:12px;color:${SKY};">${e(rightLabel)}</td>
</tr></table>
</td></tr>
${body}
<tr><td style="padding:18px 24px 24px;border-top:1px solid ${LINE};font-family:${FONT};font-size:12px;line-height:1.6;color:${SLATE};">
${footer}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function button(href: string, label: string): string {
  return `<a href="${e(href)}" style="display:inline-block;background:${SUNRISE};color:${NAVY};font-family:${FONT};font-size:15px;font-weight:600;text-decoration:none;padding:14px 22px;border-radius:12px;">${e(label)}</a>`;
}

const link = (href: string, label: string) => `<a href="${e(href)}" style="color:${SLATE};text-decoration:underline;">${e(label)}</a>`;

// ---- daily email ----

export interface DigestInput {
  /** The subscriber's jobs: already filtered, newest first. */
  jobs: DigestJob[];
  filters: DigestFilters;
  now: Date;
  unsubscribeUrl: string;
  preferencesUrl: string;
}

export function digestEmail(input: DigestInput): Email {
  const { jobs, filters, now } = input;
  const total = jobs.length;
  const companies = new Set(jobs.map((j) => j.company)).size;
  const groups = groupByRegion(jobs);
  const sections = groups.slice(0, MAX_SECTIONS);
  const folded = groups.slice(MAX_SECTIONS);
  const title = headline(total, filters);
  const subject = (whereText(filters) || filters.families.length === 1) ? title : `${title} today`;
  const intro = `At ${plural(companies, 'company', 'companies')}, opened in the last 24 hours on the employers' own career pages.`;

  const chips = groups.length > 1
    ? `<tr><td style="padding:16px 24px 0;">${groups.map((g, i) => `<a href="#r-${slugify(g.region)}" style="display:inline-block;margin:0 6px 8px 0;padding:6px 12px;border-radius:999px;background:${i === 0 ? NAVY : SKY};color:${i === 0 ? '#ffffff' : NAVY};font-family:${FONT};font-size:13px;font-weight:600;text-decoration:none;">${e(g.region)} ${g.total}</a>`).join('')}</td></tr>`
    : '';

  const row = (j: DigestJob) => `<tr><td style="padding:14px 0;border-top:1px solid ${LINE};font-family:${FONT};">
<a href="${e(SITE_URL + j.path)}" style="color:${NAVY};font-size:15px;font-weight:600;text-decoration:none;">${e(j.title)}</a><br>
<span style="font-size:13px;color:${SLATE};">${e(j.company)} · ${e(where(j))}</span>${remoteTag(j) ? ` <span style="display:inline-block;background:${SKY};color:${NAVY};border-radius:4px;padding:1px 6px;font-size:11px;font-weight:600;">Remote</span>` : ''}
</td><td align="right" style="padding:14px 0 14px 12px;border-top:1px solid ${LINE};vertical-align:top;white-space:nowrap;font-family:${MONO};font-size:12px;color:${SLATE};">${e(seenLabel(j.firstSeenAt, now))}</td></tr>`;

  const moreRow = (href: string, label: string) =>
    `<tr><td colspan="2" style="padding:12px 0;border-top:1px solid ${LINE};font-family:${FONT};"><a href="${e(href)}" style="color:${SUNRISE};font-size:14px;font-weight:600;text-decoration:none;">${e(label)} →</a></td></tr>`;

  const sectionHtml = sections.map((g) => {
    const more = g.total - g.jobs.length;
    const heading = groups.length > 1
      ? `<tr><td colspan="2" id="r-${slugify(g.region)}" style="padding:22px 0 6px;font-family:${MONO};font-size:13px;font-weight:600;letter-spacing:1px;color:${SLATE};"><a name="r-${slugify(g.region)}"></a>${e(g.region.toUpperCase())} · ${g.total}</td></tr>`
      : '';
    return heading + g.jobs.map(row).join('\n') + (more > 0 ? moreRow(g.href, `${plural(more, 'more job', 'more jobs')} in ${g.region}`) : '');
  }).join('\n');

  const foldedTotal = folded.reduce((n, g) => n + g.total, 0);
  const foldedHtml = folded.length
    ? moreRow(folded.length === 1 ? folded[0].href : `${SITE_URL}/`, `${plural(foldedTotal, 'more job', 'more jobs')} in ${andList(folded.map((g) => g.region))}`)
    : '';

  const body = `<tr><td style="padding:26px 24px 0;font-family:${FONT};">
<h1 style="margin:0;font-family:${HEAD};font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-0.8px;color:${NAVY};"><span style="color:${SUNRISE};">${total.toLocaleString('en-GB')}</span> ${e(title.replace(/^[\d,]+ /, ''))}</h1>
<p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:${SLATE};">${e(intro)}</p>
</td></tr>
${chips}
<tr><td style="padding:8px 24px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${sectionHtml}
${foldedHtml}
</table>
</td></tr>
<tr><td style="padding:22px 24px 28px;font-family:${FONT};">
${button(`${SITE_URL}/`, total > sections.reduce((n, g) => n + g.jobs.length, 0) ? `See all ${total} on firstlook` : 'Search every open job')}
<p style="margin:10px 0 0;font-size:12px;color:${SLATE};">Times are when we first saw the role (UTC). We check every employer every hour.</p>
</td></tr>`;

  const footer = `Your filters: <strong style="color:${NAVY};font-weight:600;">${e(describeFilters(filters))}</strong> · ${link(input.preferencesUrl, 'Change')}<br>
You get this email every day at 12:00 UTC because you signed up at ${link(`${SITE_URL}/`, 'firstlookroles.com')}. Days with no matching jobs send nothing.<br>
${link(input.unsubscribeUrl, 'Unsubscribe')} (one click) · ${link(`${SITE_URL}/#contact`, 'Contact us')}`;

  const textSections = sections.map((g) => {
    const lines = g.jobs.map((j) => `- ${j.title}, ${j.company} (${where(j)}${remoteTag(j) ? ', remote' : ''}) · seen ${seenLabel(j.firstSeenAt, now)} UTC\n  ${SITE_URL}${j.path}`);
    const more = g.total - g.jobs.length;
    if (more > 0) lines.push(`- ${plural(more, 'more job', 'more jobs')} in ${g.region}: ${g.href}`);
    return `${g.region.toUpperCase()} (${g.total})\n${lines.join('\n')}`;
  });
  if (folded.length) textSections.push(`${plural(foldedTotal, 'more job', 'more jobs')} in ${andList(folded.map((g) => g.region))}: ${SITE_URL}/`);
  const text = `${title}\n${intro}\n\n${textSections.join('\n\n')}\n\nEvery open job: ${SITE_URL}/\n\n`
    + `Your filters: ${describeFilters(filters)}. Change them: ${input.preferencesUrl}\n`
    + `You get this email every day at 12:00 UTC because you signed up at firstlookroles.com.\nUnsubscribe (one click): ${input.unsubscribeUrl}\n`;

  return { subject, html: shell(`${title}. ${intro}`, dateLabel(now), body, footer), text };
}

// ---- confirmation ----

export function confirmEmail(confirmUrl: string, filters: DigestFilters): Email {
  const subject = 'Confirm your firstlook daily email';
  const promise = "Confirm your address and you'll get the iGaming jobs that opened in the last 24 hours, every day at midday (12:00 UTC). Free, and every email has a one-click unsubscribe.";
  const filterLine = `Your filters: ${describeFilters(filters)}. You can change them from any email.`;
  const body = `<tr><td style="padding:30px 24px;font-family:${FONT};color:${NAVY};">
<h1 style="margin:0 0 14px;font-family:${HEAD};font-size:26px;line-height:1.2;font-weight:700;letter-spacing:-0.8px;">One click to confirm</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6;">${e(promise)}</p>
<p style="margin:0 0 20px;">${button(confirmUrl, 'Confirm my email')}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};border-radius:12px;"><tr><td style="padding:16px 18px;">
<div style="font-family:${MONO};font-size:12px;font-weight:600;letter-spacing:1px;color:${SLATE};">YOUR FILTERS</div>
<div style="margin-top:6px;font-size:14px;line-height:1.5;">${e(describeFilters(filters))}</div>
<div style="margin-top:4px;font-size:13px;color:${SLATE};">You can change them from any email.</div>
</td></tr></table>
<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:${SLATE};">Button not working? Paste this link into your browser:<br><a href="${e(confirmUrl)}" style="color:${SLATE};word-break:break-all;font-family:${MONO};font-size:12px;">${e(confirmUrl)}</a></p>
</td></tr>`;
  const footer = `Someone (hopefully you) entered this address at ${link(`${SITE_URL}/`, 'firstlookroles.com')}. If it wasn't you, ignore this email: nothing more will be sent.`;
  const text = `One click to confirm\n\n${promise}\n\nConfirm: ${confirmUrl}\n\n${filterLine}\n\nSomeone (hopefully you) entered this address at firstlookroles.com. If it wasn't you, ignore this email: nothing more will be sent.\n`;
  return { subject, html: shell('One click and the new iGaming jobs reach you every day.', '', body, footer), text };
}

export const confirmUrl = (token: string) => `${SITE_URL}/email/confirm?t=${encodeURIComponent(token)}`;
export const unsubscribeUrl = (token: string) => `${SITE_URL}/email/unsubscribe?t=${encodeURIComponent(token)}`;
export const preferencesUrl = (token: string) => `${SITE_URL}/email/preferences?t=${encodeURIComponent(token)}`;

/** Mail-link tokens are 32 base64url characters (randomBytes(24)). */
export const isMailToken = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);
