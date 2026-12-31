// Pure helpers for the server-rendered pages: URLs, the landing-page registry
// and the JobPosting structured data Google's job listings read.
import { SCHEMA_EMPLOYMENT, type Employment } from '../pipeline/worktype.js';
import { FAMILIES } from '../pipeline/classify.js';
import { EUROPEAN_REGIONS, firstPlace } from '../pipeline/location.js';
import { jobAge } from '../jobs/jobs.logic.js';

export const SITE_URL = 'https://firstlookroles.com';

/** Lower-case ASCII words joined by hyphens: "St Julian's" → "st-julians". */
export function slugify(value: string, max = 60): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ħĦ]/g, 'h')
    .replace(/['’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, max).replace(/-+$/g, '');
}

/** Characters of the job id kept in its URL. Collisions fall back to the full id lookup. */
export const SHORT_ID_LENGTH = 8;

/** /jobs/<company>-<title>-<first 8 of the uuid>. */
export function jobPath(job: { id: string; title: string; company: string }): string {
  const words = [slugify(job.company, 40), slugify(job.title, 70)].filter(Boolean).join('-');
  return `/jobs/${words ? `${words}-` : ''}${job.id.slice(0, SHORT_ID_LENGTH)}`;
}

/** The id prefix at the end of a job slug, or null when the slug cannot be one. */
export function idPrefixFromSlug(slug: string): string | null {
  const match = /(?:^|-)([0-9a-f]{8})$/.exec(slug);
  return match ? match[1] : null;
}

export function companyPath(slug: string): string {
  return `/companies/${slug}`;
}

// ---- landing pages ----

export interface Facet {
  slug: string;
  /** The value stored on jobs (region or family). */
  value: string;
  /** How a heading names it. */
  label: string;
}

interface RegionInfo {
  label: string;
  /** "in Malta", "in the UK"; remote pages phrase it differently. */
  phrase: string;
  /** ISO 3166-1 alpha-2 for JobPosting, when the region is one country. */
  country?: string;
}

/** How a heading names a region when "in <name>" reads wrong. */
const PHRASES: Record<string, string> = {
  UK: 'in the UK',
  'Isle of Man': 'on the Isle of Man',
  Netherlands: 'in the Netherlands',
  Remote: 'remote',
};

// One page per European country the classifier knows, plus Remote. Regions
// outside Europe are collected but never shown, so they get no pages.
const REGION_INFO: Record<string, RegionInfo> = Object.fromEntries([
  ...EUROPEAN_REGIONS.map((r): [string, RegionInfo] => [r.name, { label: r.name, phrase: PHRASES[r.name] ?? `in ${r.name}`, country: r.iso }]),
  ['Remote', { label: 'Remote', phrase: PHRASES.Remote }],
]);

export const REGION_FACETS: Facet[] = Object.entries(REGION_INFO).map(([value, info]) => ({ slug: slugify(value), value, label: info.label }));

const FAMILY_LABELS: Record<string, string> = {
  CRM: 'CRM',
  'Live casino': 'Live Casino',
  Retail: 'Retail and Betting Shop',
  'Customer support': 'Customer Support',
  Tech: 'Tech and Engineering',
  People: 'HR and Talent',
};

export const FAMILY_FACETS: Facet[] = FAMILIES.filter((f) => f !== 'Other').map((value) => ({ slug: slugify(value), value, label: FAMILY_LABELS[value] ?? value }));

export const regionBySlug = (slug: string) => REGION_FACETS.find((f) => f.slug === slug);
export const familyBySlug = (slug: string) => FAMILY_FACETS.find((f) => f.slug === slug);
export const regionFacet = (value: string) => REGION_FACETS.find((f) => f.value === value);
export const familyFacet = (value: string) => FAMILY_FACETS.find((f) => f.value === value);

/** Compliance roles at iGaming, fintech and crypto employers: the one page that is not iGaming only. */
export const COMPLIANCE_PATH = '/compliance-jobs';
export const COMPLIANCE_HEADING = 'Compliance and AML Jobs in Europe';

/** A combined family + location page is only worth having with this many open jobs. */
export const MIN_COMBO_JOBS = 5;

export function landingPath(family?: Facet, region?: Facet): string {
  return ['/igaming-jobs', family?.slug, region?.slug].filter(Boolean).join('/');
}

/** "iGaming Compliance Jobs in Malta", "Remote iGaming Jobs", "iGaming Jobs in the UK". */
export function landingHeading(family?: Facet, region?: Facet): string {
  const what = family ? `iGaming ${family.label} Jobs` : 'iGaming Jobs';
  if (!region) return what;
  if (region.value === 'Remote') return `Remote ${what}`;
  return `${what} ${regionPhrase(region)}`;
}

/** "in Malta", "in the UK", "remote". */
export function regionPhrase(region: Facet): string {
  return REGION_INFO[region.value]?.phrase ?? `in ${region.label}`;
}

export function countryFor(region: string): string | undefined {
  return REGION_INFO[region]?.country;
}

// ---- structured data ----

export interface PostingInput {
  title: string;
  company: string;
  companyDomain: string | null;
  logoUrl: string | null;
  externalId: string;
  location: string;
  region: string;
  remote: boolean;
  /** full-time | part-time | contract | internship, or null when unknown (then left out). */
  employment?: string | null;
  postedAt: Date | null;
  firstSeenAt: Date;
  openSince: Date;
  description: string;
  url: string;
}

/** Plain description text as the simple HTML Google accepts in `description`. */
export function descriptionHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/**
 * JobPosting for one open job, or null when Google's required fields cannot be
 * filled honestly (no description, or a remote job with no known country), or
 * when the role was first posted a year or more ago: Google asks for stale and
 * evergreen postings to stay out of its job listings.
 */
export function jobPosting(job: PostingInput, now = new Date()): Record<string, unknown> | null {
  if (!job.description) return null;
  if (jobAge(job.openSince, now) === 'very-old') return null;
  const country = countryFor(job.region);
  const remoteOnly = job.region === 'Remote';
  if ((job.remote || remoteOnly) && !country) return null;
  const posting: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: descriptionHtml(job.description),
    datePosted: (job.postedAt ?? job.firstSeenAt).toISOString(),
    identifier: { '@type': 'PropertyValue', name: job.company, value: job.externalId },
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company,
      ...(job.companyDomain ? { sameAs: `https://${job.companyDomain}` } : {}),
      ...(job.logoUrl ? { logo: job.logoUrl } : {}),
    },
    directApply: false,
    url: job.url,
  };
  const employmentType = job.employment ? SCHEMA_EMPLOYMENT[job.employment as Employment] : undefined;
  if (employmentType) posting.employmentType = employmentType;
  if (!remoteOnly) {
    posting.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        // A role posted in several places: the shown posting's own place.
        ...(job.location ? { addressLocality: firstPlace(job.location) } : {}),
        ...(country ? { addressCountry: country } : {}),
      },
    };
  }
  if (job.remote || remoteOnly) {
    posting.jobLocationType = 'TELECOMMUTE';
    posting.applicantLocationRequirements = { '@type': 'Country', name: country };
  }
  return posting;
}

/** JSON for a <script type="application/ld+json"> block: no way to close the tag from inside. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

/** Cuts text at a word boundary for meta descriptions. */
export function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,.;:–-]+$/, '')}…`;
}
