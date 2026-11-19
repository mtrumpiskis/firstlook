import { hiringActivity, type HiringCounts } from './hiring.js';
import { hiringPanel } from '../site/render.js';

const now = new Date('2027-03-01T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const counts = (over: Partial<HiringCounts> = {}): HiringCounts => ({
  watchedSince: daysAgo(100), openNow: 20, openOver90Days: 5, openOverAYear: 2,
  opened: 14, closed: 11, reposts: 3, medianDaysToClose: 33.6, closedWithKnownStart: 11, ...over,
});

describe('hiringActivity', () => {
  it('shows every figure once watched long enough', () => {
    const a = hiringActivity(counts(), now);
    expect(a).toMatchObject({ watchedDays: 100, windowDays: 90, opened: 14, closed: 11, reposts: 3, medianDaysToClose: 34, label: 'closes-fast', historyFrom: null });
  });

  it('hides history until 60 days of watching, and says when it appears', () => {
    const a = hiringActivity(counts({ watchedSince: daysAgo(10) }), now);
    expect([a.opened, a.closed, a.reposts, a.medianDaysToClose, a.label]).toEqual([null, null, null, null, null]);
    expect(a.openNow).toBe(20);
    expect(a.historyFrom).toBe(new Date(daysAgo(10).getTime() + 60 * 86_400_000).toISOString());
  });

  it('needs 10 closed roles with a known start for the median', () => {
    expect(hiringActivity(counts({ closedWithKnownStart: 9 }), now).medianDaysToClose).toBeNull();
  });

  it('only ever gives a positive label', () => {
    expect(hiringActivity(counts({ medianDaysToClose: 42 }), now).label).toBe('closes-fast');
    expect(hiringActivity(counts({ medianDaysToClose: 200 }), now).label).toBeNull();
  });

  it('covers only the days watched when under 90', () => {
    expect(hiringActivity(counts({ watchedSince: daysAgo(70) }), now).windowDays).toBe(70);
  });
});

describe('hiringPanel', () => {
  it('states facts and escapes the company name', () => {
    const html = hiringPanel('Acme <b>', hiringActivity(counts(), now));
    expect(html).toContain('Open now: 20 roles, of which 2 first posted over a year ago and 3 more than 90 days ago.');
    expect(html).toContain('In the last 90 days: 14 roles opened, 11 closed, 3 closed and posted again.');
    expect(html).toContain('median of 34 days (11 roles)');
    expect(html).toContain('Usually closes roles within 6 weeks');
    expect(html).toContain('Acme &lt;b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('says when history appears for a newly watched employer', () => {
    const html = hiringPanel('Acme', hiringActivity(counts({ watchedSince: new Date('2027-02-20T00:00:00Z'), openOver90Days: 0, openOverAYear: 0 }), now));
    expect(html).toContain('Open now: 20 roles.');
    expect(html).not.toContain('In the last');
    expect(html).toContain('appear after 60 days of watching, from 21 Apr 2027');
  });

  it('is empty for an employer with nothing to say', () => {
    expect(hiringPanel('Acme', hiringActivity(counts({ openNow: 0, watchedSince: daysAgo(5) }), now))).toBe('');
    expect(hiringPanel('Acme', hiringActivity(counts({ openNow: 0, opened: 0, closed: 0 }), now))).toBe('');
  });
});
