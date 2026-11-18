import type { JobCard } from '../jobs/jobs.service.js';
import { descriptionBody, jobCard, jobPage, listPage } from './render.js';
import {
  descriptionHtml, familyBySlug, idPrefixFromSlug, jobPath, jobPosting, jsonLd, landingHeading, landingPath, regionBySlug, slugify, truncate,
  type PostingInput,
} from './seo.js';
import { sitemapXml } from './sitemap.js';

const ID = '3f2a9c1e-1111-4222-8333-444455556666';

describe('slugs and paths', () => {
  it('slugifies accents, apostrophes and Maltese letters', () => {
    expect(slugify("St Julian's")).toBe('st-julians');
    expect(slugify('Gżira – Ħamrun')).toBe('gzira-hamrun');
    expect(slugify('Head of CRM (Casino) / EU')).toBe('head-of-crm-casino-eu');
  });

  it('builds job paths that end in the id prefix and parse back', () => {
    const path = jobPath({ id: ID, title: 'AML Analyst', company: 'Betsson Group' });
    expect(path).toBe('/jobs/betsson-group-aml-analyst-3f2a9c1e');
    expect(idPrefixFromSlug(path.slice('/jobs/'.length))).toBe('3f2a9c1e');
    expect(idPrefixFromSlug('3f2a9c1e')).toBe('3f2a9c1e');
    expect(idPrefixFromSlug('aml-analyst')).toBeNull();
  });

  it('names landing pages in plain English', () => {
    const malta = regionBySlug('malta');
    const uk = regionBySlug('uk');
    const remote = regionBySlug('remote');
    const compliance = familyBySlug('compliance');
    expect(landingHeading(compliance, malta)).toBe('iGaming Compliance Jobs in Malta');
    expect(landingHeading(undefined, uk)).toBe('iGaming Jobs in the UK');
    expect(landingHeading(familyBySlug('crm'), remote)).toBe('Remote iGaming CRM Jobs');
    expect(landingPath(compliance, malta)).toBe('/igaming-jobs/compliance/malta');
    expect(familyBySlug('other')).toBeUndefined();
  });

  it('truncates at a word boundary', () => {
    expect(truncate('one two three four', 12)).toBe('one two…');
    expect(truncate('short', 12)).toBe('short');
  });
});

const posting = (over: Partial<PostingInput> = {}): PostingInput => ({
  title: 'AML Analyst', company: 'Betsson', companyDomain: 'betssongroup.com', logoUrl: 'https://firstlookroles.com/api/logos/betsson',
  externalId: 'R123', location: "St Julian's", region: 'Malta', remote: false, postedAt: new Date('2026-11-10T09:00:00Z'),
  firstSeenAt: new Date('2026-11-10T10:00:00Z'), description: 'About the role\n\n- KYC\n- AML', url: 'https://firstlookroles.com/jobs/x', ...over,
});

describe('jobPosting', () => {
  it('fills the fields Google requires', () => {
    const p = jobPosting(posting())!;
    expect(p['@type']).toBe('JobPosting');
    expect(p.datePosted).toBe('2026-11-10T09:00:00.000Z');
    expect(p.jobLocation).toEqual({ '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: "St Julian's", addressCountry: 'MT' } });
    expect(p.hiringOrganization).toMatchObject({ name: 'Betsson', sameAs: 'https://betssongroup.com' });
    expect(p.directApply).toBe(false);
  });

  it('marks remote jobs in a known country as telecommute', () => {
    const p = jobPosting(posting({ remote: true, region: 'Cyprus' }))!;
    expect(p.jobLocationType).toBe('TELECOMMUTE');
    expect(p.applicantLocationRequirements).toEqual({ '@type': 'Country', name: 'CY' });
  });

  it('skips jobs it cannot describe honestly', () => {
    expect(jobPosting(posting({ description: '' }))).toBeNull();
    expect(jobPosting(posting({ region: 'Remote', remote: true }))).toBeNull();
  });

  it('escapes the description and cannot break out of its script tag', () => {
    expect(descriptionHtml('a <b>\n\nc')).toBe('<p>a &lt;b&gt;</p><p>c</p>');
    const out = jsonLd({ title: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ title: '</script><script>alert(1)</script>' });
  });
});

const card = (over: Partial<JobCard> = {}): JobCard => ({
  id: ID, path: '/jobs/acme-x-3f2a9c1e', title: 'Analyst <img src=x onerror=alert(1)>', company: 'Acme & Co', companySlug: 'acme', logo: null,
  location: 'Malta', region: 'Malta', remote: false, family: 'Compliance', level: 'Mid', status: 'New', url: 'https://jobs.example.com/1',
  firstSeenAt: '2026-11-18T05:00:00Z', linkedin: 'unknown', linkedinLagDays: null, ...over,
});

describe('render', () => {
  const now = new Date('2026-11-18T06:00:00Z');

  it('escapes feed text in cards', () => {
    const html = jobCard(card(), now);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('Analyst &lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Acme &amp; Co');
    expect(html).toContain('href="/jobs/acme-x-3f2a9c1e"');
  });

  it('renders a closed job without an apply button, marked noindex', () => {
    const html = jobPage({
      job: { ...card(), department: '', postedAt: null, lastSeenAt: '2026-11-17T05:00:00Z', closed: true, removedAt: '2026-11-17T06:00:00Z', externalId: 'R1', companyDomain: null, history: [] },
      description: null, summary: null, sameCompany: [], similar: [card({ id: 'b', title: 'Other' })], similarLink: null, facetLinks: [],
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Analyst' }],
      meta: { title: 't', description: 'd', path: '/jobs/acme-x-3f2a9c1e', noindex: true },
    }, now);
    expect(html).toContain('This job closed on 17 Nov 2026');
    expect(html).not.toContain('View and apply');
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
    expect(html).not.toContain('rel="canonical"');
  });

  it('paginates list pages', () => {
    const html = listPage({
      meta: { title: 't', description: 'd', path: '/igaming-jobs/malta?page=2' }, crumbs: [{ label: 'Home', href: '/' }], heading: 'iGaming Jobs in Malta',
      intro: 'x', jobs: [card()], matching: 120, page: 2, pageSize: 48, basePath: '/igaming-jobs/malta', linkGroups: [],
    }, now);
    expect(html).toContain('href="/igaming-jobs/malta" rel="prev"');
    expect(html).toContain('href="/igaming-jobs/malta?page=3" rel="next"');
    expect(html).toContain('Page 2 of 3');
    expect(html).toContain('<link rel="canonical" href="https://firstlookroles.com/igaming-jobs/malta?page=2">');
  });
});

describe('descriptionBody', () => {
  it('turns title lines into headings and merges split lists', () => {
    expect(descriptionBody('The Role\nYou will review files.\n\n- KYC\n\n- AML <b>\nBenefits:\n- Gym')).toBe(
      '<h3>The Role</h3>\n<p>You will review files.</p>\n<ul><li>KYC</li><li>AML &lt;b&gt;</li></ul>\n<h3>Benefits</h3>\n<ul><li>Gym</li></ul>',
    );
  });
});

describe('sitemapXml', () => {
  it('lists pages and jobs with lastmod', () => {
    const xml = sitemapXml({
      static: ['/'], landings: [{ path: '/igaming-jobs/malta', lastmod: new Date('2026-11-18T05:00:00Z') }], companies: [],
      jobs: [{ id: ID, title: 'AML Analyst', company: 'Betsson', lastEventAt: '2026-11-18T05:00:00Z' }],
    });
    expect(xml).toContain('<loc>https://firstlookroles.com/</loc>');
    expect(xml).toContain('<loc>https://firstlookroles.com/igaming-jobs/malta</loc><lastmod>2026-11-18T05:00:00.000Z</lastmod>');
    expect(xml).toContain('<loc>https://firstlookroles.com/jobs/betsson-aml-analyst-3f2a9c1e</loc>');
  });
});
