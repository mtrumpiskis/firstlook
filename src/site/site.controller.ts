import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Controller, Get, Headers, Logger, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DEFAULT_HIDDEN_FAMILIES, JobsService } from '../jobs/jobs.service.js';
import { regionForCountry } from '../pipeline/location.js';
import { DescriptionsService } from '../summaries/descriptions.service.js';
import { homeHtml } from './home.js';
import {
  hubPage, itemListData, jobPage, listPage,
  type Crumb, type LinkItem,
} from './render.js';
import { isComplianceRole, isIgaming } from '../pipeline/sectors.js';
import {
  companyPath, COMPLIANCE_HEADING, COMPLIANCE_PATH, familyBySlug, familyFacet, FAMILY_FACETS, idPrefixFromSlug, jobPosting, landingHeading, landingPath,
  MIN_COMBO_JOBS, regionBySlug, regionFacet, regionPhrase, REGION_FACETS, SITE_URL, truncate, type Facet,
} from './seo.js';
import { notFoundHtml } from './not-found.filter.js';
import { SiteService, type FacetCount } from './site.service.js';
import { sitemapXml } from './sitemap.js';

const PAGE_SIZE = 48;
const HOME_FILE = join(import.meta.dirname, '..', '..', 'public', 'index.html');
const RELATED = 6;
const SITEMAP_TTL_MS = 15 * 60_000;
const n = (v: number) => v.toLocaleString('en-GB');

export function pageNumber(raw: unknown): number | null {
  if (raw === undefined) return 1;
  if (typeof raw !== 'string' || !/^\d{1,4}$/.test(raw)) return null;
  const page = Number(raw);
  return page >= 1 ? page : null;
}

function sendHtml(res: Response, status: number, html: string) {
  res.status(status).type('html').set('cache-control', 'public, max-age=300').send(html);
}

/** Totals for a family and/or region from the grouped counts. */
export function total(counts: FacetCount[], family?: string, region?: string): number {
  return counts
    .filter((c) => (family ? c.family === family : !DEFAULT_HIDDEN_FAMILIES.includes(c.family)) && (!region || c.region === region))
    .reduce((sum, c) => sum + c.count, 0);
}

/**
 * The server-rendered pages search engines index: the home page, one per job, landing pages
 * per location and role family (and the busy combinations), one per company,
 * a hub linking them all, and the sitemap.
 */
@Controller()
export class SiteController {
  private readonly logger = new Logger(SiteController.name);
  /** The sitemap reads every open job: built at most once per SITEMAP_TTL_MS, whoever asks. */
  private sitemapCache: { at: number; xml: Promise<string> } | null = null;

  constructor(
    private readonly site: SiteService,
    private readonly jobs: JobsService,
    private readonly descriptions: DescriptionsService,
  ) {}

  /**
   * The home page with the newest jobs already in it: the same list, in the
   * same order, as the page's own first call to /api/jobs. If the jobs cannot
   * be read the plain page is sent and the browser tries by itself.
   */
  @Get()
  async home(@Res() res: Response, @Headers('cf-ipcountry') country?: string) {
    let html = await readFile(HOME_FILE, 'utf8');
    try {
      const [{ jobs }, totals] = await Promise.all([
        this.jobs.search({ prefer: regionForCountry(country) ?? undefined, offset: 0, limit: PAGE_SIZE }),
        this.site.totals(),
      ]);
      html = homeHtml(html, { jobs, ...totals });
    } catch (err) {
      this.logger.warn(`Home page sent without jobs: ${(err as Error).message}`);
    }
    // The order depends on the visitor's country, so shared caches must not keep it.
    res.type('html').set('cache-control', 'private, max-age=60').send(html);
  }

  @Get('jobs/:slug')
  async job(@Param('slug') slug: string, @Res() res: Response) {
    const prefix = idPrefixFromSlug(slug);
    const found = prefix ? await this.site.findJob(slug, prefix) : null;
    if (!found) return this.notFound(res, `/jobs/${slug}`);
    if (found.path !== `/jobs/${slug}`) return res.redirect(301, found.path);
    const job = await this.jobs.detail(found.id);
    if (!job) return this.notFound(res, found.path);

    let description = await this.descriptions.stored(job.id);
    if (!description && !job.closed) {
      // Fetch in the background so the next visit (or crawl) has it.
      void this.descriptions.ref(job.id).then((ref) => ref && this.descriptions.forJob(ref)).catch((err: Error) => this.logger.warn(`Description fetch for ${job.id}: ${err.message}`));
    }
    if (job.closed) description = null;
    const summary = job.closed ? null : await this.site.summary(job.id);

    const counts = await this.site.facetCounts();
    const region = regionFacet(job.region);
    const family = familyFacet(job.family);
    const combo = family && region && total(counts, family.value, region.value) >= MIN_COMBO_JOBS;
    // A fintech or crypto employer's job belongs to the compliance list, not to the iGaming pages.
    const igaming = job.igaming !== false;
    const complianceLink: LinkItem = { label: COMPLIANCE_HEADING, href: COMPLIANCE_PATH };
    const companyJobs = igaming ? `All ${job.company} jobs` : `All ${job.company} compliance jobs`;
    const crumbs: Crumb[] = [{ label: 'Home', href: '/' }, igaming ? { label: 'iGaming jobs', href: '/igaming-jobs' } : { label: 'Compliance jobs', href: COMPLIANCE_PATH }];
    if (igaming && region) crumbs.push({ label: region.label, href: landingPath(undefined, region) });
    if (igaming && family) crumbs.push({ label: family.label, href: combo ? landingPath(family, region) : landingPath(family) });
    crumbs.push({ label: job.title });

    const facetLinks: LinkItem[] = [];
    if (!igaming || isComplianceRole(job.title)) facetLinks.push(complianceLink);
    if (igaming && combo) facetLinks.push({ label: landingHeading(family, region), href: landingPath(family, region) });
    if (igaming && family) facetLinks.push({ label: landingHeading(family), href: landingPath(family) });
    if (igaming && region) facetLinks.push({ label: landingHeading(undefined, region), href: landingPath(undefined, region) });
    facetLinks.push({ label: companyJobs, href: companyPath(job.companySlug) });

    const sameCompany = (await this.jobs.search({ companyId: found.companyId, allFamilies: true, offset: 0, limit: RELATED + 1 })).jobs.filter((j) => j.id !== job.id).slice(0, RELATED);
    const similar = (await this.jobs.search({
      ...(igaming ? { family: family?.value } : { compliance: true }), regions: region ? [region.value] : undefined, offset: 0, limit: RELATED + 8,
    })).jobs.filter((j) => j.id !== job.id && !sameCompany.some((s) => s.id === j.id)).slice(0, RELATED);
    const similarLink = !igaming ? { label: 'See all', href: COMPLIANCE_PATH } : family || region ? { label: 'See all', href: combo ? landingPath(family, region) : family ? landingPath(family) : landingPath(undefined, region) } : null;

    const place = job.location ? ` · ${truncate(job.location, 32)}` : '';
    // Descriptions usually open with company boilerplate, so without an AI
    // summary the snippet is built from the facts instead.
    const role = [job.level, job.family !== 'Other' ? job.family.toLowerCase() : '', 'role'].filter(Boolean).join(' ');
    const metaDescription = summary?.overview
      ?? `${job.title} at ${job.company}${job.location ? ` in ${job.location}` : ''}${job.remote && !/remote/i.test(job.location) ? ' (remote)' : ''}. ${role.charAt(0).toUpperCase()}${role.slice(1)}, listed on ${job.company}'s own careers page. Read the full description and apply.`;
    const posting = job.closed || job.viaRecruiter ? null : jobPosting({
      title: job.title,
      company: job.company,
      companyDomain: job.companyDomain,
      logoUrl: job.logo ? SITE_URL + job.logo : null,
      externalId: job.externalId,
      location: job.location,
      region: job.region,
      remote: job.remote,
      employment: job.employment,
      postedAt: job.postedAt ? new Date(job.postedAt) : null,
      firstSeenAt: new Date(job.firstSeenAt),
      openSince: new Date(job.openSince),
      description: description ?? '',
      url: SITE_URL + found.path,
    });

    const html = jobPage({
      job,
      description,
      summary,
      crumbs,
      sameCompany,
      similar,
      similarLink,
      facetLinks,
      companyJobs,
      meta: {
        title: `${job.title} at ${job.company}${place} | firstlook`,
        description: truncate(metaDescription, 160),
        path: found.path,
        noindex: job.closed,
        structured: posting ? [posting] : [],
      },
    });
    // Google: a closed job should answer 404/410 so it leaves the job listings.
    sendHtml(res, job.closed ? 410 : 200, html);
  }

  @Get('igaming-jobs')
  async hub(@Res() res: Response) {
    const counts = await this.site.facetCounts();
    const companies = await this.site.companies();
    const regions = REGION_FACETS.map((f) => ({ label: f.label, href: landingPath(undefined, f), count: total(counts, undefined, f.value) })).filter((l) => l.count > 0).sort((a, b) => b.count - a.count);
    const families = FAMILY_FACETS.map((f) => ({ label: f.label, href: landingPath(f), count: total(counts, f.value) })).filter((l) => l.count > 0).sort((a, b) => b.count - a.count);
    const combos = FAMILY_FACETS.flatMap((f) => REGION_FACETS.map((r) => ({ label: landingHeading(f, r), href: landingPath(f, r), count: total(counts, f.value, r.value) })))
      .filter((l) => l.count >= MIN_COMBO_JOBS).sort((a, b) => b.count - a.count);
    const employers = companies.filter((c) => c.count > 0 && isIgaming(c.segment)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ label: c.name, href: companyPath(c.slug), count: c.count }));
    sendHtml(res, 200, hubPage({
      meta: {
        title: 'Browse iGaming Jobs by Location, Role and Employer | firstlook',
        description: `${n(total(counts))} open iGaming jobs at ${n(employers.length)} employers, by location, role and company. Updated every hour from the employers' own career pages.`,
        path: '/igaming-jobs',
      },
      total: total(counts),
      companies: employers.length,
      groups: [
        { title: 'By location', links: regions },
        { title: 'By role', links: families },
        { title: 'Popular searches', links: combos },
        { title: 'By employer', links: employers },
      ],
    }));
  }

  @Get('igaming-jobs/:first')
  async landingOne(@Param('first') first: string, @Query('page') page: unknown, @Res() res: Response) {
    const family = familyBySlug(first);
    const region = family ? undefined : regionBySlug(first);
    if (!family && !region) return this.notFound(res, `/igaming-jobs/${first}`);
    return this.landing(res, family, region, page);
  }

  @Get('igaming-jobs/:family/:region')
  async landingTwo(@Param('family') familySlug: string, @Param('region') regionSlug: string, @Query('page') page: unknown, @Res() res: Response) {
    const family = familyBySlug(familySlug);
    const region = regionBySlug(regionSlug);
    if (!family || !region) return this.notFound(res, `/igaming-jobs/${familySlug}/${regionSlug}`);
    return this.landing(res, family, region, page);
  }

  private async landing(res: Response, family: Facet | undefined, region: Facet | undefined, rawPage: unknown) {
    const basePath = landingPath(family, region);
    const page = pageNumber(rawPage);
    if (!page) return this.notFound(res, basePath);
    const result = await this.jobs.search({ family: family?.value, regions: region ? [region.value] : undefined, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
    if (page > 1 && !result.jobs.length) return this.notFound(res, `${basePath}?page=${page}`);
    const counts = await this.site.facetCounts();
    const hiringCompanies = await this.site.topCompanies({ family: family?.value, region: region?.value, hiddenFamilies: DEFAULT_HIDDEN_FAMILIES }, 1000);
    const top = hiringCompanies.slice(0, 5);
    const employers = hiringCompanies.length;
    const heading = landingHeading(family, region);

    const what = family ? `${family.label.toLowerCase()} jobs` : 'jobs';
    const where = region ? (region.value === 'Remote' ? ' you can do remotely' : ` ${regionPhrase(region)}`) : '';
    const hiring = top.length ? ` Hiring most right now: ${top.map((t) => `${t.name} (${t.count})`).join(', ')}.` : '';
    const intro = result.matching
      ? `${n(result.matching)} open iGaming ${what}${where} at ${n(employers)} ${employers === 1 ? 'employer' : 'employers'}, collected every hour from the employers' own career pages.${hiring}`
      : `No open iGaming ${what}${where} right now. We check every employer's career page every hour, so new roles show up here quickly.`;

    const linkGroups: { title: string; links: LinkItem[] }[] = [];
    if (region && !family) {
      linkGroups.push({ title: region.value === 'Remote' ? 'Remote roles by area' : `Roles ${regionPhrase(region)}`, links: FAMILY_FACETS.map((f) => ({ label: f.label, href: landingPath(f, region), count: total(counts, f.value, region.value) })).filter((l) => l.count >= MIN_COMBO_JOBS).sort((a, b) => b.count - a.count) });
    }
    if (family && !region) {
      linkGroups.push({ title: `${family.label} jobs by location`, links: REGION_FACETS.map((r) => ({ label: r.label, href: landingPath(family, r), count: total(counts, family.value, r.value) })).filter((l) => l.count >= MIN_COMBO_JOBS).sort((a, b) => b.count - a.count) });
    }
    if (family && region) {
      linkGroups.push({ title: 'Wider searches', links: [
        { label: landingHeading(family), href: landingPath(family), count: total(counts, family.value) },
        { label: landingHeading(undefined, region), href: landingPath(undefined, region), count: total(counts, undefined, region.value) },
      ] });
    }
    linkGroups.push({ title: 'Other locations', links: REGION_FACETS.filter((r) => r !== region).map((r) => ({ label: r.label, href: landingPath(undefined, r), count: total(counts, undefined, r.value) })).filter((l) => l.count > 0).sort((a, b) => b.count - a.count) });
    linkGroups.push({ title: 'Other roles', links: FAMILY_FACETS.filter((f) => f !== family).map((f) => ({ label: f.label, href: landingPath(f), count: total(counts, f.value) })).filter((l) => l.count > 0).sort((a, b) => b.count - a.count) });

    const crumbs: Crumb[] = [{ label: 'Home', href: '/' }, { label: 'iGaming jobs', href: '/igaming-jobs' }];
    if (family && region) crumbs.push({ label: family.label, href: landingPath(family) });
    crumbs.push({ label: family && region ? region.label : (family ?? region)!.label });

    const path = page === 1 ? basePath : `${basePath}?page=${page}`;
    const thin = family && region ? result.matching < MIN_COMBO_JOBS : result.matching === 0;
    const pageSuffix = page > 1 ? ` · Page ${page}` : '';
    sendHtml(res, 200, listPage({
      meta: {
        title: `${heading} · ${n(result.matching)} Open${pageSuffix} | firstlook`,
        description: truncate(`${heading}: ${n(result.matching)} open roles, updated every hour from the employers' own career pages.${hiring}`, 160),
        path,
        noindex: thin,
        structured: result.jobs.length ? [itemListData(result.jobs, (page - 1) * PAGE_SIZE)] : [],
      },
      crumbs,
      heading,
      intro,
      jobs: result.jobs,
      matching: result.matching,
      page,
      pageSize: PAGE_SIZE,
      basePath,
      linkGroups,
      signup: { region: region?.value, family: family?.value },
    }));
  }

  /** Compliance roles across sectors: iGaming plus the fintech and crypto employers followed only for these. */
  @Get('compliance-jobs')
  async compliance(@Query('page') rawPage: unknown, @Res() res: Response) {
    const page = pageNumber(rawPage);
    if (!page) return this.notFound(res, COMPLIANCE_PATH);
    const result = await this.jobs.search({ compliance: true, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
    if (page > 1 && !result.jobs.length) return this.notFound(res, `${COMPLIANCE_PATH}?page=${page}`);
    const employers = await this.site.complianceCompanies();
    const counts = await this.site.facetCounts();
    const family = familyBySlug('compliance')!;
    const hiring = employers.length ? ` Hiring most right now: ${employers.slice(0, 5).map((c) => `${c.name} (${c.count})`).join(', ')}.` : '';
    sendHtml(res, 200, listPage({
      meta: {
        title: `${COMPLIANCE_HEADING} · ${n(result.matching)} Open${page > 1 ? ` · Page ${page}` : ''} | firstlook`,
        description: truncate(`${n(result.matching)} open compliance, AML, KYC and financial-crime jobs in Europe at iGaming, fintech, payments and crypto employers, updated every hour.${hiring}`, 160),
        path: page === 1 ? COMPLIANCE_PATH : `${COMPLIANCE_PATH}?page=${page}`,
        noindex: result.matching === 0,
        structured: result.jobs.length ? [itemListData(result.jobs, (page - 1) * PAGE_SIZE)] : [],
      },
      crumbs: [{ label: 'Home', href: '/' }, { label: 'Compliance jobs' }],
      heading: COMPLIANCE_HEADING,
      intro: `${n(result.matching)} open compliance, AML, KYC, sanctions and financial-crime jobs at ${n(employers.length)} employers in iGaming, fintech, payments and crypto, collected every hour from the employers' own career pages.${hiring}`,
      jobs: result.jobs,
      matching: result.matching,
      page,
      pageSize: PAGE_SIZE,
      basePath: COMPLIANCE_PATH,
      linkGroups: [
        { title: 'Employers hiring for compliance', links: employers.map((c) => ({ label: c.name, href: companyPath(c.slug), count: c.count })) },
        { title: 'iGaming compliance jobs by location', links: REGION_FACETS.map((r) => ({ label: r.label, href: landingPath(family, r), count: total(counts, family.value, r.value) })).filter((l) => l.count >= MIN_COMBO_JOBS).sort((a, b) => b.count - a.count) },
      ],
      // The daily email covers iGaming employers only, so it must not promise the rest.
      signup: { family: family.value, text: 'Get new iGaming compliance jobs by email, once a day.' },
    }));
  }

  @Get('companies/:slug')
  async company(@Param('slug') slug: string, @Query('page') rawPage: unknown, @Res() res: Response) {
    const page = pageNumber(rawPage);
    const companies = await this.site.companies();
    const company = companies.find((c) => c.slug === slug);
    if (!company || !page) return this.notFound(res, companyPath(slug));
    const basePath = companyPath(company.slug);
    const result = await this.jobs.search({ companyId: company.id, allFamilies: true, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
    if (page > 1 && !result.jobs.length) return this.notFound(res, `${basePath}?page=${page}`);
    const regions = await this.site.companyRegions(company.id);
    // Of an employer outside iGaming we hold only the compliance jobs, so its page says so and claims nothing about the rest.
    const igaming = isIgaming(company.segment);
    const activity = page === 1 && igaming && company.segment !== 'recruiter' ? await this.jobs.hiringActivity(company.id) : null;
    const spread = regions.slice(0, 4).map((r) => `${n(r.count)} ${r.region === 'Remote' ? 'remote' : r.region === 'Other' ? 'elsewhere' : `in ${r.region}`}`).join(', ');
    const intro = !igaming
      ? `${company.name} has ${n(result.matching)} open compliance ${result.matching === 1 ? 'job' : 'jobs'} in Europe${spread ? ` (${spread})` : ''}. We read ${company.name}'s own careers page every hour and list only its compliance, AML and financial-crime roles.`
      : result.matching
      ? `${company.name} has ${n(result.matching)} open ${result.matching === 1 ? 'job' : 'jobs'}${spread ? ` (${spread})` : ''}. We read ${company.name}'s own careers page every hour, so new roles appear here soon after they are published.`
      : `${company.name} has no open jobs right now. We check its careers page every hour; new roles will appear here.`;
    const peers = companies.filter((c) => c.id !== company.id && c.count > 0 && c.segment === company.segment).slice(0, 15);
    const path = page === 1 ? basePath : `${basePath}?page=${page}`;
    const crumbs: Crumb[] = [{ label: 'Home', href: '/' }, igaming ? { label: 'iGaming jobs', href: '/igaming-jobs' } : { label: 'Compliance jobs', href: COMPLIANCE_PATH }, { label: company.name }];
    sendHtml(res, 200, listPage({
      meta: {
        title: `${company.name} ${igaming ? 'Jobs' : 'Compliance Jobs'} · ${n(result.matching)} Open Roles${page > 1 ? ` · Page ${page}` : ''} | firstlook`,
        description: truncate(intro, 160),
        path,
        noindex: result.matching === 0,
        structured: [
          { '@context': 'https://schema.org', '@type': 'Organization', name: company.name, url: SITE_URL + basePath },
          ...(result.jobs.length ? [itemListData(result.jobs, (page - 1) * PAGE_SIZE)] : []),
        ],
      },
      crumbs,
      heading: `${company.name} ${igaming ? 'jobs' : 'compliance jobs'}`,
      intro,
      jobs: result.jobs,
      matching: result.matching,
      page,
      pageSize: PAGE_SIZE,
      basePath,
      hiring: activity ? { company: company.name, activity } : undefined,
      linkGroups: [
        { title: 'Similar employers', links: peers.map((c) => ({ label: c.name, href: companyPath(c.slug), count: c.count })) },
        ...(igaming ? [] : [{ title: 'More', links: [{ label: COMPLIANCE_HEADING, href: COMPLIANCE_PATH }] }]),
        { title: igaming ? 'Browse by location' : 'iGaming jobs by location', links: REGION_FACETS.filter((r) => regions.some((x) => x.region === r.value)).map((r) => ({ label: r.label, href: landingPath(undefined, r) })) },
      ],
    }));
  }

  @Get('sitemap.xml')
  async sitemap(@Res() res: Response) {
    if (!this.sitemapCache || Date.now() - this.sitemapCache.at > SITEMAP_TTL_MS) {
      const xml = this.buildSitemap();
      this.sitemapCache = { at: Date.now(), xml };
      // A failed build is not kept: the next request tries again.
      xml.catch(() => { if (this.sitemapCache?.xml === xml) this.sitemapCache = null; });
    }
    res.status(200).type('application/xml').set('cache-control', 'public, max-age=900').send(await this.sitemapCache.xml);
  }

  private async buildSitemap(): Promise<string> {
    const counts = await this.site.facetCounts();
    const companies = await this.site.companies();
    const jobs = await this.site.sitemapJobs();
    const newest = (rows: FacetCount[]) => rows.reduce<Date | null>((m, r) => (!m || r.newest > m ? r.newest : m), null);
    const landings: { path: string; lastmod: Date | null }[] = [];
    for (const r of REGION_FACETS) {
      const rows = counts.filter((c) => c.region === r.value && !DEFAULT_HIDDEN_FAMILIES.includes(c.family));
      if (rows.length) landings.push({ path: landingPath(undefined, r), lastmod: newest(rows) });
    }
    for (const f of FAMILY_FACETS) {
      const rows = counts.filter((c) => c.family === f.value);
      if (rows.length) landings.push({ path: landingPath(f), lastmod: newest(rows) });
      for (const r of REGION_FACETS) {
        const combo = rows.filter((c) => c.region === r.value);
        if (total(combo, f.value, r.value) >= MIN_COMBO_JOBS) landings.push({ path: landingPath(f, r), lastmod: newest(combo) });
      }
    }
    return sitemapXml({
      static: ['/', '/about', '/igaming-jobs', COMPLIANCE_PATH],
      landings,
      companies: companies.filter((c) => c.count > 0).map((c) => ({ path: companyPath(c.slug), lastmod: c.newest })),
      jobs,
    });
  }

  private notFound(res: Response, path: string) {
    sendHtml(res, 404, notFoundHtml(path));
  }
}
