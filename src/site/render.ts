// Server-rendered pages: plain template functions over escaped values. Every
// value that came from a feed or the database goes through `e()` (or `jsonLd`
// inside structured data). Styles live in /styles.css: the CSP forbids inline.
import type { HiringActivity } from '../jobs/hiring.js';
import { FAST_CLOSE_DAYS, HIRING_MIN_CLOSED, HIRING_MIN_WATCH_DAYS } from '../jobs/hiring.js';
import type { JobCard, JobDetail } from '../jobs/jobs.service.js';
import { EMPLOYMENT_LABELS, WORKPLACE_LABELS, workTags, type Employment, type Workplace } from '../pipeline/worktype.js';
import type { JobSummaryContent } from '../summaries/summary.js';
import { companyPath, escapeHtml as e, familyFacet, jsonLd, regionFacet, regionPhrase, SITE_URL } from './seo.js';

const MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0F1F3D"/><path d="M14 50 A36 36 0 0 1 50 14" fill="none" stroke="#FF6B35" stroke-width="6" stroke-linecap="round"/><path d="M14 50 A24 24 0 0 1 38 26" fill="none" stroke="#FF6B35" stroke-width="6" stroke-linecap="round" opacity="0.7"/><path d="M14 50 A12 12 0 0 1 26 38" fill="none" stroke="#FF6B35" stroke-width="6" stroke-linecap="round" opacity="0.45"/></svg>';

export interface Crumb { label: string; href?: string }

export interface PageMeta {
  title: string;
  description: string;
  /** Path with query, e.g. /igaming-jobs/malta?page=2. Canonical URL. */
  path: string;
  noindex?: boolean;
  structured?: unknown[];
  ogImage?: string;
}

export interface LinkItem { label: string; href: string; count?: number }

const TZ = 'Europe/Malta';
const dateText = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const timeText = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dateTimeText = (d: Date) => `${dateText(d)}, ${timeText(d)}`;
const n = (v: number) => v.toLocaleString('en-GB');

export function seenText(iso: string, now: Date): string {
  const seen = new Date(iso);
  const mins = Math.round((now.getTime() - seen.getTime()) / 60000);
  if (mins < 60) return `first seen ${Math.max(1, mins)} min ago`;
  if (dateText(seen) === dateText(now)) return `first seen today ${timeText(seen)}`;
  const days = Math.round((now.getTime() - seen.getTime()) / 86400000);
  return days <= 1 ? 'first seen yesterday' : `first seen ${days} days ago`;
}

/** "today", "yesterday", "12 days ago", "14 months ago", "3 years ago". */
export function agoText(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  if (days < 730) return `${Math.round(days / 30.44)} months ago`;
  return `${Math.floor(days / 365.25)} years ago`;
}

type Dated = Pick<JobCard, 'firstSeenAt' | 'openSince' | 'dateKind' | 'age'>;

/** The card's date line: when we first saw it, or when the role was first posted if earlier. */
export function dateLine(job: Dated, now: Date): string {
  return job.dateKind === 'posted' ? `posted ${agoText(job.openSince, now)}` : seenText(job.firstSeenAt, now);
}

/** The old-role flag (empty for recent roles). openSince is a lower bound, so the claim always holds. */
export function ageFlag(job: Dated): string {
  if (job.age === 'recent') return '';
  const text = job.age === 'very-old' ? 'Over a year old' : '90+ days old';
  const title = `First posted ${dateText(new Date(job.openSince))}. Roles listed this long are often always-open postings.`;
  return ` <span class="age-flag age-${e(job.age)}" title="${e(title)}">${text}</span>`;
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

function logo(job: Pick<JobCard, 'company' | 'logo'>, extra = ''): string {
  const img = job.logo ? `<img src="${e(job.logo)}" alt="" decoding="async" loading="lazy">` : '';
  return `<div class="logo${extra}" aria-hidden="true">${e(initials(job.company))}${img}</div>`;
}

function whereLine(job: JobCard): string {
  return [job.location || job.region, ...workTags(job), job.level, job.family !== 'Other' ? job.family : ''].filter(Boolean).join(' · ');
}

export function jobCard(job: JobCard, now: Date): string {
  const tag = job.status !== 'Open' ? `<span class="tag tag-${e(job.status.toLowerCase())}">${e(job.status)}</span>` : '';
  return `<a class="card" href="${e(job.path)}">
  <div class="card-top">${logo(job)}${tag}</div>
  <div><h3>${e(job.title)}</h3><div class="company">${e(job.company)}</div></div>
  <div class="meta">${e(whereLine(job))}</div>
  <div class="seen">${e(dateLine(job, now))}${ageFlag(job)}</div>
</a>`;
}

function breadcrumbs(crumbs: Crumb[]): string {
  const items = crumbs.map((c) => `<li>${c.href ? `<a href="${e(c.href)}">${e(c.label)}</a>` : `<span aria-current="page">${e(c.label)}</span>`}</li>`).join('');
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}

export function breadcrumbData(crumbs: Crumb[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, ...(c.href ? { item: SITE_URL + c.href } : {}) })),
  };
}

function linkList(title: string, links: LinkItem[]): string {
  if (!links.length) return '';
  const items = links.map((l) => `<li><a href="${e(l.href)}">${e(l.label)}</a>${l.count !== undefined ? ` <span class="count">${n(l.count)}</span>` : ''}</li>`).join('');
  return `<section class="link-group"><h2>${e(title)}</h2><ul>${items}</ul></section>`;
}

const SOCIAL_IMAGE_ALT = 'firstlook: every new iGaming job, the moment it appears.';

function layout(meta: PageMeta, crumbs: Crumb[], heading: string, sub: string, body: string): string {
  const url = SITE_URL + meta.path;
  const image = meta.ogImage ?? `${SITE_URL}/og.png?v=2`;
  const structured = [...(meta.structured ?? []), breadcrumbData(crumbs)].map((d) => `<script type="application/ld+json">${jsonLd(d)}</script>`).join('\n  ');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${e(meta.title)}</title>
  <meta name="description" content="${e(meta.description)}">
  ${meta.noindex ? '<meta name="robots" content="noindex, follow">' : `<link rel="canonical" href="${e(url)}">`}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta name="theme-color" content="#0F1F3D">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="firstlook">
  <meta property="og:url" content="${e(url)}">
  <meta property="og:title" content="${e(meta.title)}">
  <meta property="og:description" content="${e(meta.description)}">
  <meta property="og:image" content="${e(image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${SOCIAL_IMAGE_ALT}">
  <meta property="og:locale" content="en_GB">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${e(meta.title)}">
  <meta name="twitter:description" content="${e(meta.description)}">
  <meta name="twitter:image" content="${e(image)}">
  <meta name="twitter:image:alt" content="${SOCIAL_IMAGE_ALT}">
  ${structured}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
  <link rel="stylesheet" href="/styles.css">
</head>
<body class="site">
  <header class="hero">
    <div class="wrap bar">
      <a class="brand" href="/" aria-label="firstlook home">${MARK}<span>firstlook</span></a>
      <nav class="nav">
        <a class="nav-link" href="/igaming-jobs">Browse</a>
        <a class="nav-link" href="/about">About</a>
        <a class="btn btn-navy" href="/#signup">Get jobs by email</a>
      </nav>
    </div>
    <div class="wrap hero-body hero-page">
      <div class="hero-text">
        ${breadcrumbs(crumbs)}
        <h1>${e(heading)}</h1>
        ${sub ? `<p class="sub">${e(sub)}</p>` : ''}
      </div>
    </div>
  </header>
  <main class="wrap page-main">
${body}
  </main>
  <footer class="footer">
    <div class="wrap footer-row">
      <section>
        <h2>firstlook</h2>
        <p>Every new iGaming job, the moment it appears. Collected every hour from the employers' own career pages. <a href="/">Search all jobs</a> · <a href="/#contact">Contact us</a>.</p>
      </section>
      <section>
        <h2>Browse</h2>
        <p><a href="/igaming-jobs/malta">Malta</a> · <a href="/igaming-jobs/cyprus">Cyprus</a> · <a href="/igaming-jobs/gibraltar">Gibraltar</a> · <a href="/igaming-jobs/uk">UK</a> · <a href="/igaming-jobs/remote">Remote</a> · <a href="/compliance-jobs">Compliance and AML</a> · <a href="/igaming-jobs">All locations, roles and companies</a></p>
      </section>
    </div>
  </footer>
  <script src="/site.js" type="module"></script>
  <script src="/contact.js" type="module"></script>
  <script src="/visit.js" type="module"></script>
</body>
</html>
`;
}

// ---- job page ----

export interface JobPageInput {
  job: JobDetail;
  description: string | null;
  summary: JobSummaryContent | null;
  meta: PageMeta;
  crumbs: Crumb[];
  sameCompany: JobCard[];
  similar: JobCard[];
  similarLink: LinkItem | null;
  facetLinks: LinkItem[];
  /** "All <company> jobs", or "... compliance jobs" when we hold no others. */
  companyJobs?: string;
}

const HISTORY_TEXT: Record<string, string> = {
  imported: 'Already open when we started watching this employer',
  created: 'Posted',
  changed: 'Changed',
  reposted: 'Posted again after being closed',
  removed: "Closed on the employer's site",
};

function list(title: string, items: string[]): string {
  return items.length ? `<div><h3>${e(title)}</h3><ul>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul></div>` : '';
}

function summaryBox(s: JobSummaryContent): string {
  // Summaries made before employmentType existed lack it.
  const chips = [s.salary, s.workArrangement, s.employmentType, ...s.languages.map((l) => `Speaks ${l}`)].filter((c): c is string => Boolean(c));
  return `<section class="summary" aria-labelledby="summary-title">
  <div class="group-label" id="summary-title">Summary</div>
  <p class="summary-overview">${e(s.overview)}</p>
  ${chips.length ? `<div class="summary-chips">${chips.map((c) => `<span>${e(c)}</span>`).join('')}</div>` : ''}
  ${list("What you'll do", s.responsibilities)}
  ${list('What you need', s.requirements)}
  ${list('Nice to have', s.niceToHave)}
  ${list('Benefits', s.benefits)}
</section>`;
}

/** A short line on its own, without closing punctuation, reads as a section title ("The Role", "Benefits:"). */
const isHeading = (line: string) => line.length <= 60 && !/[.,;!?]$/.test(line) && !line.startsWith('- ');

/** Plain description text (from htmlToText) as paragraphs, subheadings and lists. */
export function descriptionBody(text: string): string {
  const blocks: string[] = [];
  let items: string[] = [];
  let para: string[] = [];
  const flushList = () => { if (items.length) blocks.push(`<ul>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`); items = []; };
  const flushPara = () => { if (para.length) blocks.push(`<p>${para.map(e).join('<br>')}</p>`); para = []; };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { flushPara(); continue; }
    if (line.startsWith('- ')) { flushPara(); items.push(line.slice(2)); continue; }
    flushList();
    if (isHeading(line) && !para.length) { blocks.push(`<h3>${e(line.replace(/:$/, ''))}</h3>`); continue; }
    para.push(line);
  }
  flushPara();
  flushList();
  return blocks.join('\n');
}

function descriptionBlock(text: string, company: string): string {
  return `<section class="description" aria-labelledby="description-title">
  <h2 id="description-title">Job description</h2>
  <p class="note">As published by ${e(company)}.</p>
  <div class="description-body">${descriptionBody(text)}</div>
</section>`;
}

/** A sentence under the apply button for roles first posted 90+ days ago. */
export function ageNote(job: Dated): string {
  if (job.age === 'recent') return '';
  const when = job.age === 'very-old' ? 'over a year ago' : 'more than 90 days ago';
  return `<p class="note age-note">First posted on ${e(dateText(new Date(job.openSince)))}, ${when}. Roles listed this long are often always-open postings, so check with the employer that it is still being filled.</p>`;
}

/**
 * What the daily email would bring for this region and area: "new Payments
 * jobs in Malta", "new remote iGaming jobs". Same as signupPhrase in public/app.js.
 */
export function signupPhrase(region?: string, family?: string): string {
  const area = family ? familyFacet(family)?.label : undefined;
  const what = `${area ?? 'iGaming'} jobs`;
  const where = region ? regionFacet(region) : undefined;
  if (!where) return `new ${what}`;
  if (where.value === 'Remote') return `new remote ${what}`;
  return `new ${what} ${regionPhrase(where)}`;
}

/** Opens the sign-up dialog on the home page with this region and area ticked. */
export function signupHref(region?: string, family?: string): string {
  const p = new URLSearchParams();
  if (region && regionFacet(region)) p.set('region', region);
  if (family && familyFacet(family)) p.set('family', family);
  const q = p.toString();
  return q ? `/#signup&${q}` : '/#signup';
}

function signupNudge(text: string, region?: string, family?: string): string {
  return `<div class="nudge"><span>${e(text)}</span><a class="link-btn" href="${e(signupHref(region, family))}">Sign up free</a></div>`;
}

export function jobPage(input: JobPageInput, now = new Date()): string {
  const { job } = input;
  const imported = job.history.some((h) => h.type === 'imported');
  const facts: [string, string][] = ([
    ['Location', job.location || job.region],
    ['Work type', job.workplace ? WORKPLACE_LABELS[job.workplace as Workplace] ?? '' : job.remote ? 'Remote' : ''],
    ['Job type', job.employment ? EMPLOYMENT_LABELS[job.employment as Employment] ?? '' : ''],
    ['Level', job.level],
    ['Area', job.family !== 'Other' ? job.family : ''],
    ['Department', job.department],
    ['Posted by employer', job.postedAt ? dateText(new Date(job.postedAt)) : ''],
    ['First posted', job.dateKind === 'posted' && job.openSince !== job.postedAt ? dateText(new Date(job.openSince)) : ''],
    ['First seen', !imported ? dateTimeText(new Date(job.firstSeenAt)) : ''],
    ['Last checked', dateTimeText(new Date(job.lastSeenAt))],
  ] as [string, string][]).filter(([, v]) => v);
  const tag = job.closed ? '' : job.status !== 'Open' ? `<span class="tag tag-${e(job.status.toLowerCase())}">${e(job.status)}</span>` : '';
  const closed = job.closed
    ? `<p class="job-closed">This job closed${job.removedAt ? ` on ${e(dateText(new Date(job.removedAt)))}` : ''}: it is no longer on ${e(job.company)}'s site. Similar open jobs are below.</p>`
    : '';
  const apply = job.closed || !job.url ? '' : `<a class="btn btn-orange btn-big" href="${e(job.url)}" target="_blank" rel="noopener nofollow">View and apply on ${e(job.company)}'s site ↗</a>`;
  const history = job.history.length
    ? `<section class="history-box"><h2>History</h2><ol class="history">${job.history.map((h) => `<li><time datetime="${e(h.at)}">${e(dateTimeText(new Date(h.at)))}</time><span>${e(HISTORY_TEXT[h.type] ?? h.type)}</span>${h.changes.map((c) => `<span class="meta">${e(c)}</span>`).join('')}</li>`).join('')}</ol></section>`
    : '';
  const cards = (title: string, jobs: JobCard[], more?: LinkItem | null) => jobs.length
    ? `<section class="related"><div class="related-head"><h2>${e(title)}</h2>${more ? `<a href="${e(more.href)}">${e(more.label)}</a>` : ''}</div><div class="grid">${jobs.map((j) => jobCard(j, now)).join('\n')}</div></section>`
    : '';

  const body = `<div class="job-layout">
  <article class="job-main">
    <div class="job-head">${logo(job, ' logo-lg')}<div><a class="company-link" href="${e(companyPath(job.companySlug))}">${e(job.company)}</a>${tag ? ` ${tag}` : ''}</div></div>
    ${closed}
    ${job.closed && job.igaming !== false ? signupNudge(`Don't miss the next one: get ${signupPhrase(job.region, job.family)} by email, once a day.`, job.region, job.family) : ''}
    <div class="job-actions">${apply}<span class="fine">${e(dateLine(job, now))}${ageFlag(job)}</span></div>
    ${job.closed ? '' : ageNote(job)}
    ${input.summary ? summaryBox(input.summary) : ''}
    ${input.description ? descriptionBlock(input.description, job.company) : `<p class="note">The full description is on ${e(job.company)}'s site.</p>`}
  </article>
  <aside class="job-side">
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>
    ${history}
    ${job.closed || job.igaming === false ? '' : signupNudge(`Get ${signupPhrase(job.region, job.family)} in a free daily email.`, job.region, job.family)}
    ${input.facetLinks.length ? `<nav class="side-links" aria-label="More jobs like this"><h2>More jobs like this</h2><ul>${input.facetLinks.map((l) => `<li><a href="${e(l.href)}">${e(l.label)}</a></li>`).join('')}</ul></nav>` : ''}
  </aside>
</div>
${cards(`More jobs at ${job.company}`, input.sameCompany, { label: input.companyJobs ?? `All ${job.company} jobs`, href: companyPath(job.companySlug) })}
${cards('Similar jobs', input.similar, input.similarLink)}`;
  return layout(input.meta, input.crumbs, job.title, `${job.company}${job.location ? ` · ${job.location}` : ''}`, body);
}

// ---- list pages (landing, company) ----

export interface ListPageInput {
  meta: PageMeta;
  crumbs: Crumb[];
  heading: string;
  intro: string;
  jobs: JobCard[];
  matching: number;
  page: number;
  pageSize: number;
  /** Path without ?page, for pager links. */
  basePath: string;
  linkGroups: { title: string; links: LinkItem[] }[];
  /** Company pages: the employer's hiring activity, shown under the intro. */
  hiring?: { company: string; activity: HiringActivity };
  /** Landing pages: the region and area the daily-email nudge pre-ticks. */
  signup?: { region?: string; family?: string; text?: string };
}

const roles = (k: number) => `${n(k)} ${k === 1 ? 'role' : 'roles'}`;

/**
 * Facts about an employer's hiring, never a verdict: what opened, closed and
 * was reposted, and how long closed roles had been up. History figures stay
 * hidden until we have watched long enough (see hiring.ts).
 */
export function hiringPanel(company: string, a: HiringActivity): string {
  if (!a.watchedSince || (a.openNow === 0 && !a.opened && !a.closed)) return '';
  const lines: string[] = [];
  const old = [
    a.openOverAYear ? `${n(a.openOverAYear)} first posted over a year ago` : '',
    a.openOver90Days - a.openOverAYear ? `${n(a.openOver90Days - a.openOverAYear)} more than 90 days ago` : '',
  ].filter(Boolean);
  lines.push(`Open now: ${roles(a.openNow)}${old.length ? `, of which ${old.join(' and ')}` : ''}.`);
  if (a.opened !== null && a.closed !== null && a.reposts !== null) {
    lines.push(`In the last ${n(a.windowDays)} days: ${roles(a.opened)} opened, ${n(a.closed)} closed${a.reposts ? `, ${n(a.reposts)} closed and posted again` : ''}.`);
  }
  if (a.medianDaysToClose !== null) {
    lines.push(`Roles that closed had been up for a median of ${n(a.medianDaysToClose)} days (${roles(a.closedSample)}).`);
  } else if (a.opened !== null) {
    lines.push(`Time to close appears once ${n(HIRING_MIN_CLOSED)} roles with a known start date have closed (${n(a.closedSample)} so far).`);
  }
  const since = dateText(new Date(a.watchedSince));
  const pending = a.historyFrom
    ? ` Opening, closing and time-to-close figures appear after ${n(HIRING_MIN_WATCH_DAYS)} days of watching, from ${dateText(new Date(a.historyFrom))}.`
    : '';
  const label = a.label === 'closes-fast' ? `<span class="hiring-label">Usually closes roles within ${n(FAST_CLOSE_DAYS / 7)} weeks</span>` : '';
  return `<section class="hiring" aria-labelledby="hiring-title">
  <div class="hiring-head"><h2 id="hiring-title">Hiring activity</h2>${label}</div>
  <ul>${lines.map((l) => `<li>${e(l)}</li>`).join('')}</ul>
  <p class="note">From ${e(company)}'s own careers page since we started watching on ${e(since)}, European roles only. A closed role may have been filled or withdrawn.${e(pending)}</p>
</section>`;
}

export function listPage(input: ListPageInput, now = new Date()): string {
  const pages = Math.max(1, Math.ceil(input.matching / input.pageSize));
  const href = (p: number) => (p === 1 ? input.basePath : `${input.basePath}?page=${p}`);
  const pager = pages > 1
    ? `<nav class="pager" aria-label="Pages">${input.page > 1 ? `<a class="btn btn-outline" href="${e(href(input.page - 1))}" rel="prev">← Newer jobs</a>` : '<span></span>'}<span>Page ${input.page} of ${pages}</span>${input.page < pages ? `<a class="btn btn-outline" href="${e(href(input.page + 1))}" rel="next">Older jobs →</a>` : '<span></span>'}</nav>`
    : '';
  const grid = input.jobs.length
    ? `<div class="grid">${input.jobs.map((j) => jobCard(j, now)).join('\n')}</div>`
    : '<div class="empty">No open jobs here right now. New ones appear within the hour of being published.</div>';
  const signup = input.signup
    ? signupNudge(input.signup.text ?? `Get ${signupPhrase(input.signup.region, input.signup.family)} by email, once a day.`, input.signup.region, input.signup.family)
    : '';
  const body = `<p class="page-intro">${e(input.intro)}</p>
${signup}
${input.hiring && input.page === 1 ? hiringPanel(input.hiring.company, input.hiring.activity) : ''}
${grid}
${pager}
<div class="link-groups">${input.linkGroups.map((g) => linkList(g.title, g.links)).join('\n')}</div>`;
  return layout(input.meta, input.crumbs, input.heading, `${n(input.matching)} open ${input.matching === 1 ? 'job' : 'jobs'}, updated every hour`, body);
}

export function itemListData(jobs: JobCard[], offset: number): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: jobs.map((j, i) => ({ '@type': 'ListItem', position: offset + i + 1, url: SITE_URL + j.path, name: `${j.title} at ${j.company}` })),
  };
}

// ---- hub ----

export interface HubInput {
  meta: PageMeta;
  total: number;
  companies: number;
  groups: { title: string; links: LinkItem[] }[];
}

export function hubPage(input: HubInput): string {
  const body = `<p class="page-intro">${n(input.total)} open jobs at ${n(input.companies)} iGaming operators, suppliers and platforms, collected every hour from their own career pages. Pick a location, a type of role or an employer.</p>
<div class="link-groups">${input.groups.map((g) => linkList(g.title, g.links)).join('\n')}</div>`;
  return layout(input.meta, [{ label: 'Home', href: '/' }, { label: 'iGaming jobs' }], 'Browse iGaming jobs', 'By location, by role and by employer', body);
}

// ---- errors ----

export function notFoundPage(path: string, links: LinkItem[]): string {
  return layout(
    { title: 'Page not found · firstlook', description: 'This page does not exist.', path, noindex: true },
    [{ label: 'Home', href: '/' }, { label: 'Not found' }],
    'Page not found',
    'The link may be old, or the job may have been removed a while ago.',
    `<div class="link-groups">${linkList('Browse open jobs', links)}</div>`,
  );
}

// ---- email links (confirm, unsubscribe) ----

/** A short page for the links in emails: a message and optionally a one-button form. Never indexed. */
export function emailLinkPage(input: { path: string; heading: string; text: string; form?: { action: string; label: string } }): string {
  const form = input.form
    ? `<form method="post" action="${e(input.form.action)}"><button type="submit" class="btn btn-orange btn-big">${e(input.form.label)}</button></form>`
    : '<p><a class="btn btn-navy" href="/">Browse the jobs</a></p>';
  return layout(
    { title: `${input.heading} · firstlook`, description: input.text, path: input.path, noindex: true },
    [{ label: 'Home', href: '/' }, { label: 'Email' }],
    input.heading,
    input.text,
    `<div class="prose-wrap">${form}</div>`,
  );
}

/** The "Change filters" page linked from every daily email. Never indexed. */
export function emailPreferencesPage(input: { action: string; regions: string[]; families: string[]; chosen: { regions: string[]; families: string[] }; saved: boolean }): string {
  const group = (legend: string, hint: string, name: string, values: string[], chosen: string[]) => `<fieldset class="pref-group">
<legend>${e(legend)}</legend>
<p class="pref-hint">${e(hint)}</p>
<div class="group-options">${values.map((v) => `<label class="pill pref-pill"><input type="checkbox" name="${name}" value="${e(v)}"${chosen.includes(v) ? ' checked' : ''}>${e(v)}</label>`).join('')}</div>
</fieldset>`;
  const body = `<form class="prose-wrap pref-form" method="post" action="${e(input.action)}">
${input.saved ? '<p class="pref-saved" role="status">Saved. Your next daily email follows these filters.</p>' : ''}
${group('Countries', 'Leave all unticked for every country in Europe.', 'regions', input.regions, input.chosen.regions)}
${group('Areas', 'Leave all unticked for every area.', 'families', input.families, input.chosen.families)}
<p><button type="submit" class="btn btn-orange btn-big">Save filters</button></p>
</form>`;
  return layout(
    { title: 'Daily email filters · firstlook', description: 'Choose the countries and areas in your daily email.', path: '/email/preferences', noindex: true },
    [{ label: 'Home', href: '/' }, { label: 'Email filters' }],
    'Your daily email filters',
    'Pick the countries and areas you want. The email only lists jobs that match.',
    body,
  );
}
