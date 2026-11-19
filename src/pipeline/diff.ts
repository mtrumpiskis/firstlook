// Works out what changed for one source between the jobs we hold and the
// jobs a fetch just returned. Pure: the pipeline service applies the result.

import type { RawJob } from '../collect/types.js';
import { isGenericPosting } from './classify.js';

/**
 * A feed item worth storing: it has an id and a title, is a real role (not a
 * talent pool), and links to a web page. The URL becomes the Apply link, so
 * anything but http(s) from a third-party feed is refused.
 */
export function isCollectable(r: RawJob): boolean {
  return Boolean(r.externalId && r.title) && /^https?:\/\//i.test(r.url ?? '') && !isGenericPosting(r.title);
}

/**
 * The fields a recruiter cares about: a change in any of them is an event.
 * The exact location text is not one of them, only its region: multi-office
 * jobs on some feeds name a different office on each read, which would
 * otherwise show as a "change" every hour.
 */
export const TRACKED_FIELDS = ['title', 'region', 'remote', 'department', 'level'] as const;
export type TrackedField = (typeof TRACKED_FIELDS)[number];

export interface JobFields {
  title: string;
  location: string;
  region: string;
  remote: boolean;
  department: string;
  level: string;
}

export interface HeldJob {
  id: string;
  externalId: string;
  fields: JobFields;
  removedAt: Date | null;
}

export interface FetchedJob {
  externalId: string;
  fields: JobFields;
}

export interface Diff {
  created: FetchedJob[];
  changed: { id: string; fields: JobFields; changes: Partial<Record<TrackedField, [unknown, unknown]>> }[];
  /** Was removed, is back under the same id. */
  reopened: { id: string; fields: JobFields }[];
  unchanged: string[];
  /** Only untracked fields (the location text) differ: update without an event. */
  silent: { id: string; fields: JobFields }[];
  removed: string[];
}

export function diffJobs(held: HeldJob[], fetched: FetchedJob[], opts: { allowRemovals: boolean }): Diff {
  const byExternal = new Map(held.map((h) => [h.externalId, h]));
  const seen = new Set<string>();
  const diff: Diff = { created: [], changed: [], reopened: [], unchanged: [], silent: [], removed: [] };

  for (const f of fetched) {
    if (seen.has(f.externalId)) continue; // feeds occasionally repeat an item
    seen.add(f.externalId);
    const h = byExternal.get(f.externalId);
    if (!h) {
      diff.created.push(f);
      continue;
    }
    if (h.removedAt) {
      diff.reopened.push({ id: h.id, fields: f.fields });
      continue;
    }
    const changes: Partial<Record<TrackedField, [unknown, unknown]>> = {};
    for (const key of TRACKED_FIELDS) {
      if (h.fields[key] !== f.fields[key]) changes[key] = [h.fields[key], f.fields[key]];
    }
    if (Object.keys(changes).length) diff.changed.push({ id: h.id, fields: f.fields, changes });
    else if (h.fields.location !== f.fields.location) diff.silent.push({ id: h.id, fields: f.fields });
    else diff.unchanged.push(h.id);
  }

  if (opts.allowRemovals) {
    for (const h of held) if (!h.removedAt && !seen.has(h.externalId)) diff.removed.push(h.id);
  }
  return diff;
}

/**
 * Removals are skipped when a fetch looks broken rather than empty: a board
 * that had several jobs and now returns none (or under a fifth) is far more
 * often a layout change or an outage than a company closing every role.
 */
export function removalsLookSafe(previousOpen: number, fetchedCount: number): boolean {
  if (previousOpen < 5) return true;
  return fetchedCount >= Math.ceil(previousOpen * 0.2);
}

/**
 * Some feeds (Workable) list a multi-office job once per office under the
 * same id. Merge them into one job whose location names every office, in
 * feed order, so the result is the same on every read.
 */
export function mergeDuplicates(jobs: RawJob[]): RawJob[] {
  const byId = new Map<string, RawJob & { places: string[] }>();
  for (const j of jobs) {
    const existing = byId.get(j.externalId);
    if (!existing) {
      byId.set(j.externalId, { ...j, places: j.location ? [j.location] : [] });
      continue;
    }
    if (j.location && !existing.places.includes(j.location)) existing.places.push(j.location);
    existing.remote ||= j.remote;
  }
  return [...byId.values()].map(({ places, ...j }) => ({ ...j, location: places.join(' / ') }));
}

/** Employer dates before this are feed junk (epoch zero, placeholder years). */
const EARLIEST_PLAUSIBLE = Date.UTC(2000, 0, 1);

/**
 * The earliest moment a new job's role is known to have been listed: now, the
 * employer's own posting date if earlier, or the `openSince` of the closed job
 * it reposts (closed and posted again under a new id). Never later than the
 * truth, so the age flags built on it never overstate.
 */
export function openSinceFor(now: Date, postedAt: Date | null, reposts: Date[] = []): Date {
  let t = now.getTime();
  if (postedAt && postedAt.getTime() >= EARLIEST_PLAUSIBLE) t = Math.min(t, postedAt.getTime());
  for (const r of reposts) t = Math.min(t, r.getTime());
  return new Date(t);
}
