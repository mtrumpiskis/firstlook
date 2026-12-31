// The home page: public/index.html with the newest jobs and the counts written
// in, so crawlers and visitors without JavaScript see them. app.js then loads
// the same list from /api/jobs and takes over.
import type { JobCard } from '../jobs/jobs.service.js';
import { jobCard } from './render.js';
import { escapeHtml as e } from './seo.js';

export interface HomeInput {
  jobs: JobCard[];
  /** Every open job on the site and the employers they are at, as in /api/summary. */
  openJobs: number;
  companies: number;
}

const n = (v: number) => v.toLocaleString('en-GB');

/** Fills the element with this opening tag, which must be in the page exactly once and hold only text. */
function fill(page: string, openTag: string, html: string): string {
  const start = page.indexOf(openTag);
  if (start < 0 || page.indexOf(openTag, start + 1) >= 0) throw new Error(`index.html: expected exactly one ${openTag}`);
  const from = start + openTag.length;
  return page.slice(0, from) + html + page.slice(page.indexOf('</', from));
}

/** The counts sentence is the same as loadSummary() in public/app.js. */
export function homeHtml(page: string, input: HomeInput, now = new Date()): string {
  if (!input.jobs.length) return page;
  const withCounts = fill(page, '<p class="sub" id="sub">', e(`${n(input.openJobs)} open roles in Europe at ${input.companies} iGaming companies, updated every hour.`));
  return fill(withCounts, '<div class="grid" id="grid">', input.jobs.map((j) => jobCard(j, now)).join('\n'));
}
