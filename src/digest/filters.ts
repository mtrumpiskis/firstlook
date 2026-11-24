// A subscriber's filters for the daily email: which countries (regions) and
// which areas (role families). An empty list means "all". Pure.
import { FAMILIES } from '../pipeline/classify.js';
import { EUROPEAN_REGIONS } from '../pipeline/location.js';
import { DEFAULT_HIDDEN_FAMILIES } from '../jobs/jobs.service.js';

export interface DigestFilters {
  regions: string[];
  families: string[];
}

/** Hubs first (the site's own order), then the other European countries A–Z. */
const HUBS = ['Malta', 'Remote', 'Cyprus', 'Gibraltar', 'Isle of Man', 'UK'];
export const FILTER_REGIONS: string[] = [
  ...HUBS,
  ...EUROPEAN_REGIONS.map((r) => r.name).filter((n) => !HUBS.includes(n)).sort((a, b) => a.localeCompare(b)),
].filter((n, i, all) => all.indexOf(n) === i && (n === 'Remote' || EUROPEAN_REGIONS.some((r) => r.name === n)));

/** Every family but "Other", which is not an area anyone picks. */
export const FILTER_FAMILIES: string[] = FAMILIES.filter((f) => f !== 'Other');

const MAX_PICKS = 40;

/** Accepts anything (a JSON array, a form field that is a string or an array) and keeps known values only. */
export function cleanList(value: unknown, allowed: readonly string[]): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  const picked = new Set(list.filter((v): v is string => typeof v === 'string').slice(0, MAX_PICKS));
  return allowed.filter((a) => picked.has(a));
}

export function cleanFilters(input: { regions?: unknown; families?: unknown }): DigestFilters {
  return { regions: cleanList(input.regions, FILTER_REGIONS), families: cleanList(input.families, FILTER_FAMILIES) };
}

/**
 * Whether a job belongs in this subscriber's email. Remote is its own region
 * (as on the site). Without chosen areas, Retail stays out, as in the site's
 * default view; picking Retail brings it in.
 */
export function matchesFilters(job: { region: string; family: string }, f: DigestFilters): boolean {
  if (f.regions.length && !f.regions.includes(job.region)) return false;
  if (f.families.length) return f.families.includes(job.family);
  return !DEFAULT_HIDDEN_FAMILIES.includes(job.family);
}

const PLACE: Record<string, string> = { UK: 'the UK', Netherlands: 'the Netherlands', 'Isle of Man': 'the Isle of Man' };
const place = (region: string) => PLACE[region] ?? region;

/** "in Malta", "in Malta or remote", "remote", "" (several countries or all). */
export function whereText(f: DigestFilters): string {
  const countries = f.regions.filter((r) => r !== 'Remote');
  const remote = f.regions.includes('Remote');
  if (countries.length === 1) return `in ${place(countries[0])}${remote ? ' or remote' : ''}`;
  if (!countries.length && remote) return 'remote';
  return '';
}

/** "Tech", "iGaming" (no area or several). Used as "6 new Tech jobs". */
export function areaText(f: DigestFilters): string {
  return f.families.length === 1 ? f.families[0] : 'iGaming';
}

/** For the footer: "Malta, Remote · Tech, Customer support". */
export function describeFilters(f: DigestFilters): string {
  const where = f.regions.length ? f.regions.join(', ') : 'All of Europe';
  const what = f.families.length ? f.families.join(', ') : 'All areas';
  return `${where} · ${what}`;
}
