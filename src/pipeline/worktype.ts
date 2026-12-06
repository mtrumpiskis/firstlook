/**
 * Work type (on-site / hybrid / remote) and job type (full-time, part-time,
 * contract, internship) for the "Work type" and "Job type" filters. Pure.
 *
 * Three sources, read together:
 * - the hiring system's own field, kept as published in `jobs.feedWorkplace` /
 *   `jobs.feedEmployment` ("Hybrid", "Fixed-term contract", "Employee FTC");
 * - the title and location text ("Hybrid, Sliema", "Freelance Translator");
 * - the AI summary's `workArrangement` / `employmentType` (read from the ad).
 *
 * When sources disagree the most specific wins: remote over hybrid over
 * on-site (many systems default to on-site), internship over contract over
 * part-time over full-time. Unknown stays null: a filter never guesses.
 */

export type Workplace = 'onsite' | 'hybrid' | 'remote';
export type Employment = 'full-time' | 'part-time' | 'contract' | 'internship';

const WORKPLACE_ORDER: Workplace[] = ['onsite', 'hybrid', 'remote'];
const EMPLOYMENT_ORDER: Employment[] = ['full-time', 'part-time', 'contract', 'internship'];

/** Filter values as the site shows them, in display order. */
export const WORKPLACE_LABELS: Record<Workplace, string> = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };
export const EMPLOYMENT_LABELS: Record<Employment, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  contract: 'Contract / freelance',
  internship: 'Internship',
};

const norm = (value: unknown) => (typeof value === 'string' ? value.toLowerCase().replace(/[_/-]+/g, ' ').replace(/\s+/g, ' ').trim() : '');

/**
 * A hiring system's or the summary's work-arrangement text: "Hybrid",
 * "ON_SITE", "fully" (Teamtailor), "remote-location" (Breezy), "Hybrid, 3
 * office days", "Fully remote". "none", "unspecified" and the like are null.
 */
export function workplaceFrom(value: unknown): Workplace | null {
  const t = norm(value);
  if (!t) return null;
  if (/\bhybrid\b/.test(t)) return 'hybrid';
  // Teamtailor's remoteStatus says just "fully".
  const remote = t === 'fully' || /\b(remote|telecommut\w*|virtual|anywhere|work from home|home based)\b/.test(t);
  // "2 days remote, 3 in the office" is hybrid in all but name.
  if (remote && /\boffice\b/.test(t) && !/\bfully remote\b/.test(t)) return 'hybrid';
  if (remote) return 'remote';
  if (/\b(on ?site|in office|office based|in person)\b/.test(t)) return 'onsite';
  return null;
}

/**
 * A hiring system's or the summary's employment text: "Fixed-term contract",
 * "fulltime_permanent" (Recruitee), "permanent part-time" (Personio),
 * "Employee FTC" (HiBob), "Temp" (Comeet), "Temps plein" (Breezy, French).
 */
export function employmentFrom(value: unknown): Employment | null {
  const t = norm(value);
  if (!t) return null;
  if (/\b(intern|internship|trainee|traineeship|apprentice|apprenticeship|stage|stagiaire|alternance|praktikum|werkstudent|working student)\b/.test(t)) return 'internship';
  const part = /\b(part ?time|parttime|temps partiel|teilzeit)\b/.test(t);
  // "Permanent contract" is not a contract job.
  if (/\b(permanent|cdi|indefinite|unlimited|open ended)\b/.test(t)) return part ? 'part-time' : 'full-time';
  if (/\b(contract|contractor|freelance|freelancer|temp|temporary|fixed ?term|ftc|cdd|interim|seasonal|b2b)\b/.test(t)) return 'contract';
  if (part) return 'part-time';
  if (/\b(full ?time|fulltime|temps plein|vollzeit)\b/.test(t)) return 'full-time';
  return null;
}

/** Work type stated in a title or location: "Hybrid", "On-site". */
function workplaceInText(...texts: string[]): Workplace | null {
  const t = norm(texts.join(' | '));
  if (/\bhybrid\b/.test(t)) return 'hybrid';
  if (/\b(on site|onsite|office based)\b/.test(t)) return 'onsite';
  return null;
}

/**
 * Job type stated in a title. Stricter than `employmentFrom`: "Contract
 * Manager" and "Trainee Dealer" are jobs, not contract terms or internships.
 */
export function employmentInTitle(title: string): Employment | null {
  const t = title.toLowerCase();
  if (/\b(intern|internship|apprentice|apprenticeship|werkstudent|working student|stagiaire|alternance|alternant)\b/.test(t)) return 'internship';
  // French "Stage - Data Analytics F/H"; "Stage Manager" elsewhere is a job.
  if (/^stage\s*[-–:|(]|\(stage\)|[-–]\s*stage\b/.test(t)) return 'internship';
  if (/\b(freelance|freelancer|contractor|fixed[- ]term|temporary|ftc|b2b)\b/.test(t)) return 'contract';
  if (/\b(maternity|paternity|parental) (cover|leave)\b/.test(t)) return 'contract';
  // "(Contract)", "- Contract", "12 month contract", "Contract role": the terms, not the work.
  if (/\(\s*contract\b|[-–|,]\s*contract\s*(?:\)|$|role\b)|\b\d+[- ]?months?\s+contract\b|\bcontract\s+(?:role|position|basis)\b/.test(t)) return 'contract';
  if (/\bpart[- ]?time\b/.test(t)) return 'part-time';
  return null;
}

function mostSpecific<T>(order: T[], values: (T | null)[]): T | null {
  let best = -1;
  for (const v of values) if (v !== null) best = Math.max(best, order.indexOf(v));
  return best < 0 ? null : order[best];
}

export interface WorkTypeInput {
  title: string;
  location: string;
  remote: boolean;
  region: string;
  feedWorkplace: string;
  feedEmployment: string;
  /** The AI summary's fields, when the job has one (older summaries lack employmentType). */
  summaryWorkArrangement?: unknown;
  summaryEmploymentType?: unknown;
}

/** What `jobs.workplace` holds. A remote job (the `remote` flag, the Remote region) is always remote. */
export function jobWorkplace(j: WorkTypeInput): Workplace | null {
  if (j.remote || j.region === 'Remote') return 'remote';
  return mostSpecific(WORKPLACE_ORDER, [workplaceFrom(j.feedWorkplace), workplaceInText(j.title, j.location), workplaceFrom(j.summaryWorkArrangement)]);
}

/** What `jobs.employment` holds. */
export function jobEmployment(j: WorkTypeInput): Employment | null {
  return mostSpecific(EMPLOYMENT_ORDER, [employmentFrom(j.feedEmployment), employmentInTitle(j.title), employmentFrom(j.summaryEmploymentType)]);
}

/** A filter value from the query string ("Hybrid", "hybrid", "Contract / freelance", "contract"), or null if unknown. */
export function canonicalWorkplace(value: string): Workplace | null {
  const v = value.trim().toLowerCase();
  return (Object.entries(WORKPLACE_LABELS).find(([k, label]) => k === v || label.toLowerCase() === v)?.[0] as Workplace | undefined) ?? null;
}

export function canonicalEmployment(value: string): Employment | null {
  const v = value.trim().toLowerCase();
  return (Object.entries(EMPLOYMENT_LABELS).find(([k, label]) => k === v || label.toLowerCase() === v)?.[0] as Employment | undefined) ?? null;
}

/**
 * The short tags a job card adds after its location: "Hybrid", "Remote"
 * (unless the location already says so), "Contract", "Part-time",
 * "Internship". On-site and full-time are the usual case and add nothing.
 */
export function workTags(job: { location: string; remote: boolean; workplace: string | null; employment: string | null }): string[] {
  const tags: string[] = [];
  if (job.workplace === 'hybrid') tags.push('Hybrid');
  else if ((job.workplace === 'remote' || job.remote) && !/remote/i.test(job.location)) tags.push('Remote');
  if (job.employment === 'contract') tags.push('Contract');
  else if (job.employment === 'part-time') tags.push('Part-time');
  else if (job.employment === 'internship') tags.push('Internship');
  return tags;
}

/** schema.org JobPosting employmentType for a stored job type. */
export const SCHEMA_EMPLOYMENT: Record<Employment, string> = { 'full-time': 'FULL_TIME', 'part-time': 'PART_TIME', contract: 'CONTRACTOR', internship: 'INTERN' };
