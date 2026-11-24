import { describe, expect, it } from 'vitest';
import { confirmEmail, confirmUrl, digestEmail, groupByRegion, headline, isMailToken, PER_REGION, preferencesUrl, seenLabel, unsubscribeUrl, type DigestJob } from './digest.logic.js';
import { cleanFilters, describeFilters, matchesFilters, type DigestFilters } from './filters.js';

const NOW = new Date('2026-12-01T12:05:00Z');
const TOKEN = 'a'.repeat(32);
const ALL: DigestFilters = { regions: [], families: [] };

const job = (over: Partial<DigestJob> = {}): DigestJob => ({
  title: 'Senior Backend Engineer',
  company: 'Acme Gaming',
  location: 'Sliema, Malta',
  region: 'Malta',
  remote: false,
  family: 'Tech',
  firstSeenAt: new Date('2026-12-01T09:14:00Z'),
  path: '/jobs/acme-gaming-senior-backend-engineer-1a2b3c4d',
  ...over,
});

const many = (n: number, over: Partial<DigestJob>) => Array.from({ length: n }, (_, i) => job({ ...over, title: `Role ${i}`, company: `Co ${i}` }));
const mail = (jobs: DigestJob[], filters = ALL) => digestEmail({ jobs, filters, now: NOW, unsubscribeUrl: unsubscribeUrl(TOKEN), preferencesUrl: preferencesUrl(TOKEN) });

describe('groupByRegion', () => {
  it('puts Malta, then Remote, then the rest by size', () => {
    const groups = groupByRegion([...many(3, { region: 'UK' }), ...many(1, { region: 'Remote' }), ...many(5, { region: 'Spain' }), ...many(2, { region: 'Malta' })]);
    expect(groups.map((g) => g.region)).toEqual(['Malta', 'Remote', 'Spain', 'UK']);
  });

  it('lists PER_REGION per region, and many more when there is only one', () => {
    expect(groupByRegion([...many(12, { region: 'Malta' }), job({ region: 'UK' })])[0].jobs).toHaveLength(PER_REGION);
    expect(groupByRegion(many(12, { region: 'Malta' }))[0].jobs).toHaveLength(12);
  });

  it('links a region to its landing page, or home without one', () => {
    expect(groupByRegion([job({ region: 'UK' })])[0].href).toBe('https://firstlookroles.com/igaming-jobs/uk');
    expect(groupByRegion([job({ region: 'Other' })])[0].href).toBe('https://firstlookroles.com/');
  });
});

describe('filters', () => {
  it('keeps known regions and families only, in canonical order', () => {
    expect(cleanFilters({ regions: ['UK', 'Mars', 'Malta', 'Malta'], families: 'Tech' })).toEqual({ regions: ['Malta', 'UK'], families: ['Tech'] });
    expect(cleanFilters({ regions: 'nope', families: [1, null] })).toEqual(ALL);
  });

  it('matches by region and family, and leaves Retail out unless picked', () => {
    const f = { regions: ['Malta', 'Remote'], families: ['Tech'] };
    expect(matchesFilters({ region: 'Malta', family: 'Tech' }, f)).toBe(true);
    expect(matchesFilters({ region: 'Remote', family: 'Tech' }, f)).toBe(true);
    expect(matchesFilters({ region: 'UK', family: 'Tech' }, f)).toBe(false);
    expect(matchesFilters({ region: 'Malta', family: 'Marketing' }, f)).toBe(false);
    expect(matchesFilters({ region: 'UK', family: 'Retail' }, ALL)).toBe(false);
    expect(matchesFilters({ region: 'UK', family: 'Retail' }, { regions: [], families: ['Retail'] })).toBe(true);
  });

  it('describes the filters for the footer', () => {
    expect(describeFilters(ALL)).toBe('All of Europe · All areas');
    expect(describeFilters({ regions: ['Malta', 'Remote'], families: ['Tech', 'Customer support'] })).toBe('Malta, Remote · Tech, Customer support');
  });
});

describe('headline', () => {
  it('follows the filters', () => {
    expect(headline(40, ALL)).toBe('40 new iGaming jobs');
    expect(headline(6, { regions: ['Malta'], families: ['Tech'] })).toBe('6 new Tech jobs in Malta');
    expect(headline(1, { regions: ['UK', 'Remote'], families: [] })).toBe('1 new iGaming job in the UK or remote');
    expect(headline(3, { regions: ['Remote'], families: ['Tech'] })).toBe('3 new remote Tech jobs');
    expect(headline(9, { regions: ['Malta', 'Cyprus'], families: ['Tech', 'CRM'] })).toBe('9 new iGaming jobs');
  });
});

describe('seenLabel', () => {
  it('prints the time on the day of sending, else the weekday too', () => {
    expect(seenLabel(new Date('2026-12-01T09:14:00Z'), NOW)).toBe('09:14');
    expect(seenLabel(new Date('2026-11-30T21:40:00Z'), NOW)).toBe('Mon 21:40');
  });
});

describe('digestEmail', () => {
  it('counts jobs and companies, adds "today" only when unfiltered', () => {
    const m = mail([job(), job({ region: 'UK', company: 'Other Co' })]);
    expect(m.subject).toBe('2 new iGaming jobs today');
    expect(m.html).toContain('At 2 companies');
    expect(m.html).toContain('TUE 1 DEC');
    expect(m.text).toContain('https://firstlookroles.com/jobs/acme-gaming-senior-backend-engineer-1a2b3c4d');
    expect(mail([job()], { regions: ['Malta'], families: ['Tech'] }).subject).toBe('1 new Tech job in Malta');
  });

  it('escapes feed text in the HTML part', () => {
    const m = mail([job({ title: '<img src=x onerror=alert(1)>', company: 'A & B "Co"' })]);
    expect(m.html).not.toContain('<img src=x');
    expect(m.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(m.html).toContain('A &amp; B &quot;Co&quot;');
  });

  it('gives three regions a section and folds the rest into one line', () => {
    const m = mail([...many(2, { region: 'Malta' }), ...many(2, { region: 'Remote' }), ...many(4, { region: 'UK' }), ...many(3, { region: 'Spain' }), ...many(1, { region: 'Cyprus' })]);
    expect(m.html).toContain('4 more jobs in Spain and Cyprus');
    expect(m.html).toContain('href="#r-malta"');
  });

  it('links the rest of a busy region', () => {
    expect(mail([...many(7, { region: 'Malta' }), job({ region: 'UK' })]).html).toContain('2 more jobs in Malta');
  });

  it('carries the filters, the change link and the unsubscribe link', () => {
    const m = mail([job()], { regions: ['Malta'], families: ['Tech'] });
    expect(m.html).toContain('Malta · Tech');
    expect(m.html).toContain(`/email/preferences?t=${TOKEN}`);
    expect(m.html).toContain(`/email/unsubscribe?t=${TOKEN}`);
    expect(m.text).toContain(`Unsubscribe (one click): https://firstlookroles.com/email/unsubscribe?t=${TOKEN}`);
  });

  it('tags remote roles outside the Remote region', () => {
    expect(mail([job({ remote: true, location: 'Malta' })]).text).toContain('(Malta, remote)');
  });
});

describe('confirmation', () => {
  it('carries the confirm link and the chosen filters', () => {
    const m = confirmEmail(confirmUrl(TOKEN), { regions: ['Malta'], families: [] });
    expect(m.html).toContain(`https://firstlookroles.com/email/confirm?t=${TOKEN}`);
    expect(m.text).toContain(`https://firstlookroles.com/email/confirm?t=${TOKEN}`);
    expect(m.text).toContain('Your filters: Malta · All areas.');
  });

  it('accepts only well-formed tokens', () => {
    expect(isMailToken(TOKEN)).toBe(true);
    expect(isMailToken('short')).toBe(false);
    expect(isMailToken(`${'a'.repeat(31)}'`)).toBe(false);
    expect(isMailToken(['x'])).toBe(false);
  });
});
