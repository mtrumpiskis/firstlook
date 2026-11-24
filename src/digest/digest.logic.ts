// The daily email and the sign-up confirmation: pure templates over escaped
// values. Job titles, companies and locations come from third-party feeds, so
// every one goes through `e()` in the HTML part.
import { escapeHtml as e, landingPath, regionFacet, SITE_URL } from '../site/seo.js';

export interface DigestJob {
  title: string;
  company: string;
  location: string;
  region: string;
  remote: boolean;
  /** The job's page on the site, e.g. /jobs/acme-croupier-1a2b3c4d. */
  path: string;
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

/** Roles listed per region before the rest become a "more in …" link. */
export const PER_REGION = 10;

/** Regions pinned to the top of the email, in this order; the rest follow by size. */
const PINNED_REGIONS = ['Malta', 'Remote'];

export interface RegionGroup {
  region: string;
  /** Every new job in the region. */
  total: number;
  /** The ones the email lists. */
  jobs: DigestJob[];
  /** Where "N more" points: the region's landing page, or the home page. */
  moreHref: string;
}

/**
 * Jobs by region: Malta, then Remote, then the others by number of new roles.
 * Each region lists up to PER_REGION, and the email up to `maxJobs` in all.
 * Input order is kept inside a region (newest first from the query).
 */
export function groupByRegion(jobs: DigestJob[], maxJobs: number): RegionGroup[] {
  const byRegion = new Map<string, DigestJob[]>();
  for (const job of jobs) byRegion.set(job.region, [...(byRegion.get(job.region) ?? []), job]);
  const rank = (r: string) => (PINNED_REGIONS.includes(r) ? PINNED_REGIONS.indexOf(r) : PINNED_REGIONS.length);
  const regions = [...byRegion.entries()].sort(
    ([a, ja], [b, jb]) => rank(a) - rank(b) || jb.length - ja.length || a.localeCompare(b),
  );
  let budget = maxJobs;
  return regions.map(([region, list]) => {
    const shown = list.slice(0, Math.max(0, Math.min(PER_REGION, budget)));
    budget -= shown.length;
    const facet = regionFacet(region);
    return { region, total: list.length, jobs: shown, moreHref: SITE_URL + (facet ? landingPath(undefined, facet) : '/') };
  });
}

const dayText = (d: Date) =>
  d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Malta' });

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/**
 * Where the role is (the company is shown separately). No level: classify.ts
 * defaults untagged titles to Mid, and the email must not print a guess.
 */
function detail(job: DigestJob): string {
  const where = job.location || job.region;
  return job.remote && !/remote/i.test(where) ? `${where} (remote)` : where;
}

// ---- layout ----

const NAVY = '#0F1F3D';
const SUNRISE = '#FF6B35';
const SLATE = '#5B6478';
const PAPER = '#F7F8FB';
const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function shell(preheader: string, body: string, footer: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>firstlook</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;">
<tr><td style="background:${NAVY};border-radius:12px 12px 0 0;padding:18px 24px;">
<a href="${SITE_URL}/" style="font-family:Sora,${FONT};font-size:20px;font-weight:700;color:#ffffff;text-decoration:none;">firstlook</a>
</td></tr>
<tr><td style="padding:24px;font-family:${FONT};font-size:15px;line-height:1.5;color:${NAVY};">
${body}
</td></tr>
<tr><td style="padding:16px 24px 24px;font-family:${FONT};font-size:12px;line-height:1.5;color:${SLATE};border-top:1px solid #E3E8F0;">
${footer}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function button(href: string, label: string): string {
  return `<a href="${e(href)}" style="display:inline-block;background:${SUNRISE};color:${NAVY};font-weight:600;text-decoration:none;padding:12px 20px;border-radius:8px;">${e(label)}</a>`;
}

// ---- daily email ----

export interface DigestInput {
  jobs: DigestJob[];
  /** Companies the new jobs belong to. */
  companies: number;
  maxJobs: number;
  now: Date;
  unsubscribeUrl: string;
}

export function digestEmail(input: DigestInput): Email {
  const total = input.jobs.length;
  const groups = groupByRegion(input.jobs, input.maxJobs);
  const listed = groups.reduce((n, g) => n + g.jobs.length, 0);
  const headline = `${plural(total, 'new iGaming job', 'new iGaming jobs')} at ${plural(input.companies, 'company', 'companies')}`;
  const subject = `${plural(total, 'new iGaming job', 'new iGaming jobs')} today`
    + (groups[0]?.region === 'Malta' ? ` (${groups[0].total} in Malta)` : '');
  const intro = `Opened in the last 24 hours on the employers' own career pages. ${dayText(input.now)}.`;

  const sections = groups.map((g) => {
    const items = g.jobs.map((j) => `<tr><td style="padding:10px 0;border-top:1px solid #E3E8F0;">
<a href="${e(SITE_URL + j.path)}" style="color:${NAVY};font-weight:600;text-decoration:none;">${e(j.title)}</a><br>
<span style="color:${NAVY};">${e(j.company)}</span> <span style="color:${SLATE};">· ${e(detail(j))}</span>
</td></tr>`).join('\n');
    const more = g.total - g.jobs.length;
    const moreRow = more > 0
      ? `<tr><td style="padding:10px 0;border-top:1px solid #E3E8F0;"><a href="${e(g.moreHref)}" style="color:${SUNRISE};font-weight:600;text-decoration:none;">${e(plural(more, 'more job', 'more jobs'))} in ${e(g.region)} →</a></td></tr>`
      : '';
    return `<h2 style="margin:24px 0 4px;font-family:Sora,${FONT};font-size:16px;color:${NAVY};">${e(g.region)} <span style="color:${SLATE};font-weight:400;">${g.total}</span></h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${items}
${moreRow}
</table>`;
  }).join('\n');

  const body = `<h1 style="margin:0 0 6px;font-family:Sora,${FONT};font-size:22px;line-height:1.3;color:${NAVY};">${e(headline)}</h1>
<p style="margin:0;color:${SLATE};">${e(intro)}</p>
${sections}
<p style="margin:28px 0 0;">${button(`${SITE_URL}/`, listed < total ? `See all ${total} on firstlook` : 'Search every open job')}</p>`;

  const footer = footerHtml(input.unsubscribeUrl);

  const textSections = groups.map((g) => {
    const lines = g.jobs.map((j) => `- ${j.title}, ${j.company} (${detail(j)})\n  ${SITE_URL}${j.path}`);
    const more = g.total - g.jobs.length;
    if (more > 0) lines.push(`- ${plural(more, 'more job', 'more jobs')} in ${g.region}: ${g.moreHref}`);
    return `${g.region.toUpperCase()} (${g.total})\n${lines.join('\n')}`;
  }).join('\n\n');
  const text = `${headline}\n${intro}\n\n${textSections}\n\nEvery open job: ${SITE_URL}/\n\n${footerText(input.unsubscribeUrl)}\n`;

  return { subject, html: shell(`${headline}. ${intro}`, body, footer), text };
}

function footerHtml(unsubscribeUrl: string): string {
  return `You get this email every morning because you signed up at <a href="${SITE_URL}/" style="color:${SLATE};">firstlookroles.com</a>. Days with no new jobs send nothing.<br>
<a href="${e(unsubscribeUrl)}" style="color:${SLATE};">Unsubscribe</a> (one click) · <a href="${SITE_URL}/#contact" style="color:${SLATE};">Contact us</a>`;
}

function footerText(unsubscribeUrl: string): string {
  return `You get this email every morning because you signed up at firstlookroles.com.\nUnsubscribe (one click): ${unsubscribeUrl}`;
}

// ---- confirmation ----

export function confirmEmail(confirmUrl: string): Email {
  const subject = 'Confirm your firstlook daily email';
  const body = `<h1 style="margin:0 0 12px;font-family:Sora,${FONT};font-size:22px;color:${NAVY};">One click to confirm</h1>
<p style="margin:0 0 20px;">Confirm your address and you'll get the new iGaming jobs every morning at 7:30 (Malta time). Free, and you can unsubscribe in one click.</p>
<p style="margin:0 0 20px;">${button(confirmUrl, 'Confirm my email')}</p>
<p style="margin:0;color:${SLATE};font-size:13px;">Or paste this link into your browser:<br><a href="${e(confirmUrl)}" style="color:${SLATE};word-break:break-all;">${e(confirmUrl)}</a></p>`;
  const footer = `Someone (hopefully you) entered this address at <a href="${SITE_URL}/" style="color:${SLATE};">firstlookroles.com</a>. If it wasn't you, ignore this email: nothing more will be sent.`;
  const text = `One click to confirm\n\nConfirm your address and you'll get the new iGaming jobs every morning at 7:30 (Malta time). Free, and you can unsubscribe in one click.\n\nConfirm: ${confirmUrl}\n\nSomeone (hopefully you) entered this address at firstlookroles.com. If it wasn't you, ignore this email: nothing more will be sent.\n`;
  return { subject, html: shell('Confirm your address to get the new iGaming jobs every morning.', body, footer), text };
}

export const confirmUrl = (token: string) => `${SITE_URL}/email/confirm?t=${encodeURIComponent(token)}`;
export const unsubscribeUrl = (token: string) => `${SITE_URL}/email/unsubscribe?t=${encodeURIComponent(token)}`;

/** Mail-link tokens are 32 base64url characters (randomBytes(24)). */
export const isMailToken = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);
