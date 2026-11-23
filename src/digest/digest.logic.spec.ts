import { describe, expect, it } from 'vitest';
import { confirmEmail, confirmUrl, digestEmail, groupByRegion, isMailToken, PER_REGION, unsubscribeUrl, type DigestJob } from './digest.logic.js';

const job = (over: Partial<DigestJob> = {}): DigestJob => ({
  title: 'Senior Backend Engineer',
  company: 'Acme Gaming',
  location: 'Sliema, Malta',
  region: 'Malta',
  remote: false,
  path: '/jobs/acme-gaming-senior-backend-engineer-1a2b3c4d',
  ...over,
});

const many = (n: number, over: Partial<DigestJob>) => Array.from({ length: n }, (_, i) => job({ ...over, title: `Role ${i}` }));
const NOW = new Date('2026-12-01T06:30:00Z');
const TOKEN = 'a'.repeat(32);

describe('groupByRegion', () => {
  it('puts Malta, then Remote, then the rest by size', () => {
    const groups = groupByRegion([...many(3, { region: 'UK' }), ...many(1, { region: 'Remote' }), ...many(5, { region: 'Spain' }), ...many(2, { region: 'Malta' })], 60);
    expect(groups.map((g) => g.region)).toEqual(['Malta', 'Remote', 'Spain', 'UK']);
  });

  it('lists up to PER_REGION per region and up to the cap in all', () => {
    const groups = groupByRegion([...many(15, { region: 'Malta' }), ...many(15, { region: 'UK' })], 14);
    expect(groups[0]).toMatchObject({ total: 15 });
    expect(groups[0].jobs).toHaveLength(PER_REGION);
    expect(groups[1].jobs).toHaveLength(4);
    expect(groups[1].moreHref).toBe('https://firstlookroles.com/igaming-jobs/uk');
  });

  it('links regions without a landing page to the home page', () => {
    expect(groupByRegion([job({ region: 'Other' })], 60)[0].moreHref).toBe('https://firstlookroles.com/');
  });
});

describe('digestEmail', () => {
  it('counts jobs and companies and names Malta in the subject', () => {
    const mail = digestEmail({ jobs: [job(), job({ region: 'UK' })], companies: 1, maxJobs: 60, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN) });
    expect(mail.subject).toBe('2 new iGaming jobs today (1 in Malta)');
    expect(mail.html).toContain('2 new iGaming jobs at 1 company');
    expect(mail.html).toContain('Tuesday 1 December');
    expect(mail.text).toContain('https://firstlookroles.com/jobs/acme-gaming-senior-backend-engineer-1a2b3c4d');
  });

  it('says one job, and leaves Malta out of the subject when it has none', () => {
    const mail = digestEmail({ jobs: [job({ region: 'Spain' })], companies: 1, maxJobs: 60, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN) });
    expect(mail.subject).toBe('1 new iGaming job today');
  });

  it('escapes feed text in the HTML part', () => {
    const mail = digestEmail({ jobs: [job({ title: '<img src=x onerror=alert(1)>', company: 'A & B "Co"' })], companies: 1, maxJobs: 60, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN) });
    expect(mail.html).not.toContain('<img src=x');
    expect(mail.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(mail.html).toContain('A &amp; B &quot;Co&quot;');
  });

  it('links the rest of a busy region and carries the unsubscribe link', () => {
    const mail = digestEmail({ jobs: many(12, { region: 'Malta' }), companies: 3, maxJobs: 60, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN) });
    expect(mail.html).toContain('2 more jobs in Malta');
    expect(mail.html).toContain(`/email/unsubscribe?t=${TOKEN}`);
    expect(mail.text).toContain(`Unsubscribe (one click): https://firstlookroles.com/email/unsubscribe?t=${TOKEN}`);
  });

  it('marks remote roles', () => {
    const mail = digestEmail({ jobs: [job({ remote: true, location: 'Malta' })], companies: 1, maxJobs: 60, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN) });
    expect(mail.text).toContain('(Malta (remote))');
  });
});

describe('confirmation', () => {
  it('carries the confirm link in both parts', () => {
    const mail = confirmEmail(confirmUrl(TOKEN));
    expect(mail.html).toContain(`https://firstlookroles.com/email/confirm?t=${TOKEN}`);
    expect(mail.text).toContain(`https://firstlookroles.com/email/confirm?t=${TOKEN}`);
  });

  it('accepts only well-formed tokens', () => {
    expect(isMailToken(TOKEN)).toBe(true);
    expect(isMailToken('short')).toBe(false);
    expect(isMailToken(`${'a'.repeat(31)}'`)).toBe(false);
    expect(isMailToken(['x'])).toBe(false);
  });
});
