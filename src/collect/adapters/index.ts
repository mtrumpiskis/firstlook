import { XMLParser } from 'fast-xml-parser';
import { clean, place, toDate, type Adapter, type FetchInit, type RawJob } from '../types.js';

const enc = encodeURIComponent;
const isRemote = (...texts: unknown[]) =>
  texts.some((t) => typeof t === 'string' && /remote|anywhere|work from home/i.test(t));

// Each parse* function is pure (body in, jobs out) so specs cover it with
// fixtures; each adapter only adds the URL and pagination.

export function parseGreenhouse(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { jobs?: any[] };
  return (data.jobs ?? []).map((j) => ({
    externalId: String(j.id),
    title: clean(j.title),
    location: place(j.location?.name),
    remote: isRemote(j.location?.name),
    department: '',
    url: j.absolute_url ?? `https://job-boards.greenhouse.io/${key}/jobs/${j.id}`,
    postedAt: toDate(j.first_published ?? j.updated_at),
  }));
}

export function parseLever(body: string): RawJob[] {
  const data = JSON.parse(body) as any[];
  if (!Array.isArray(data)) return [];
  return data.map((j) => ({
    externalId: String(j.id),
    title: clean(j.text),
    location: place(j.categories?.location),
    remote: j.workplaceType === 'remote' || isRemote(j.categories?.location),
    workplace: clean(j.workplaceType),
    employment: clean(j.categories?.commitment),
    department: clean(j.categories?.department ?? j.categories?.team),
    url: j.hostedUrl,
    postedAt: toDate(j.createdAt),
  }));
}

export function parseAshby(body: string): RawJob[] {
  const data = JSON.parse(body) as { jobs?: any[] };
  return (data.jobs ?? [])
    .filter((j) => j.isListed !== false)
    .map((j) => ({
      externalId: String(j.id),
      title: clean(j.title),
      location: place(j.location),
      remote: j.workplaceType === 'Remote' || (j.isRemote === true && j.workplaceType !== 'Hybrid'),
      workplace: clean(j.workplaceType),
      employment: clean(j.employmentType),
      department: clean(j.department ?? j.team),
      url: j.jobUrl,
      postedAt: toDate(j.publishedAt),
    }));
}

export function parseSmartRecruiters(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { content?: any[] };
  return (data.content ?? []).map((j) => ({
    externalId: String(j.id),
    title: clean(j.name),
    location: place(j.location?.fullLocation ?? [j.location?.city, j.location?.country].filter(Boolean).join(', ')),
    remote: j.location?.remote === true,
    // Both flags false is not a statement that the job is on site.
    workplace: j.location?.remote === true ? 'remote' : j.location?.hybrid === true ? 'hybrid' : '',
    employment: clean(j.typeOfEmployment?.label),
    department: clean(j.department?.label ?? j.function?.label),
    url: `https://jobs.smartrecruiters.com/${key}/${j.id}`,
    postedAt: toDate(j.releasedDate),
  }));
}

export function parseRecruitee(body: string): RawJob[] {
  const data = JSON.parse(body) as { offers?: any[] };
  return (data.offers ?? []).map((j) => ({
    externalId: String(j.id),
    title: clean(j.title),
    location: place(j.location ?? [j.city, j.country].filter(Boolean).join(', ')),
    remote: j.remote === true,
    workplace: j.hybrid === true ? 'hybrid' : j.remote === true ? 'remote' : j.on_site === true ? 'onsite' : '',
    employment: clean(j.employment_type_code),
    department: clean(j.department),
    url: j.careers_url,
    postedAt: toDate(String(j.published_at ?? j.created_at ?? '').replace(' UTC', 'Z').replace(' ', 'T')),
  }));
}

const xml = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, isArray: (name) => ['position', 'item', 'location'].includes(name) });

export function parsePersonio(body: string, key: string): RawJob[] {
  const data = xml.parse(body) as { 'workzag-jobs'?: { position?: any[] } };
  return (data['workzag-jobs']?.position ?? []).map((j) => ({
    externalId: String(j.id),
    title: clean(j.name),
    location: place(j.office),
    remote: isRemote(j.office),
    // "permanent" / "intern" / "freelance" and "full-time" / "part-time".
    employment: clean([j.employmentType, j.schedule].filter((v) => typeof v === 'string').join(' ')),
    department: clean(j.department),
    url: `https://${key}.jobs.personio.de/job/${j.id}`,
    postedAt: toDate(j.createdAt),
  }));
}

export function parseTeamtailor(body: string): RawJob[] {
  const data = xml.parse(body) as { rss?: { channel?: { item?: any[] } } };
  return (data.rss?.channel?.item ?? []).map((j) => {
    const locs: any[] = j.locations?.location ?? [];
    const locations = locs.map((l) => clean(l.name) || [clean(l.city), clean(l.country)].filter(Boolean).join(', '));
    const location = place(locations.filter(Boolean).join(' / '));
    return {
      externalId: String(j.guid),
      title: clean(j.title),
      location,
      remote: j.remoteStatus === 'fully' || isRemote(location),
      workplace: clean(j.remoteStatus),
      department: clean(j.department),
      url: clean(j.link),
      postedAt: toDate(j.pubDate),
    };
  });
}

export function parseWorkable(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { jobs?: any[] };
  return (data.jobs ?? []).map((j) => {
    // Multi-office jobs rotate their primary city between reads; the full,
    // sorted list of offices is stable.
    const all: string[] = Array.isArray(j.locations)
      ? [...new Set<string>(j.locations.filter((l: any) => !l.hidden).map((l: any) => [l.city, l.country].filter(Boolean).join(', ')).filter(Boolean))].sort()
      : [];
    const loc = all.length ? all.join(' / ') : [j.city, j.country].filter(Boolean).join(', ');
    return {
      externalId: String(j.shortcode ?? j.code ?? j.url),
      title: clean(j.title),
      location: place(loc),
      remote: j.telecommuting === true,
      employment: clean(j.employment_type),
      department: clean(j.department),
      url: j.url ?? `https://apply.workable.com/${key}/j/${j.shortcode}/`,
      postedAt: toDate(j.published_on ?? j.created_at),
    };
  });
}

export function parseBambooHr(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { result?: any[] };
  return (data.result ?? []).map((j) => {
    const loc = j.location ?? {};
    const ats = j.atsLocation ?? {};
    const location = place([loc.city ?? ats.city, loc.state ?? ats.state ?? ats.province, ats.country].filter(Boolean).join(', '));
    return {
      externalId: String(j.id),
      title: clean(j.jobOpeningName),
      location,
      // locationType: 0 on site, 1 remote, 2 hybrid.
      remote: j.isRemote === true || String(j.locationType) === '1',
      workplace: ({ 0: 'onsite', 1: 'remote', 2: 'hybrid' } as Record<string, string>)[String(j.locationType)] ?? '',
      employment: clean(j.employmentStatusLabel),
      department: clean(j.departmentLabel),
      url: `https://${key}.bamboohr.com/careers/${j.id}`,
      postedAt: null,
    };
  });
}

export function parsePinpoint(body: string): RawJob[] {
  const data = JSON.parse(body) as { data?: any[] };
  return (data.data ?? []).map((j) => {
    const location = place([j.location?.city, j.location?.name].filter(Boolean).join(', '));
    return {
      externalId: String(j.id),
      title: clean(j.title),
      location,
      remote: j.workplace_type === 'remote' || isRemote(location),
      workplace: clean(j.workplace_type),
      employment: clean(j.employment_type),
      department: clean(j.job?.department?.name),
      url: j.url,
      postedAt: null,
    };
  });
}

export function parseBreezy(body: string): RawJob[] {
  const data = JSON.parse(body) as any[];
  if (!Array.isArray(data)) return [];
  return data.map((j) => {
    const locs: any[] = Array.isArray(j.locations) && j.locations.length ? j.locations : [j.location ?? {}];
    const location = place(locs.map((l) => [l.city, l.country?.name].filter(Boolean).join(', ') || clean(l.name)).filter(Boolean).sort().join(' / '));
    return {
      externalId: String(j.id),
      title: clean(j.name),
      location,
      // is_remote is also true for hybrid jobs; remote_details says which.
      remote: j.location?.remote_details?.value === 'remote',
      workplace: clean(j.location?.remote_details?.value),
      employment: clean(j.type?.name),
      department: clean(j.department),
      url: j.url,
      postedAt: toDate(j.published_date),
    };
  });
}

/**
 * Workday keys are "<tenant>.<wdN>/<site>", from the board URL
 * https://draftkings.wd1.myworkdayjobs.com/DraftKings. The tenant is always
 * the first label of the host.
 */
export function workdayBoard(key: string): { host: string; tenant: string; site: string } {
  const m = /^([a-z0-9-]+)\.(wd\d+)\/([A-Za-z0-9_-]+)$/.exec(key);
  if (!m) throw new Error(`Bad Workday key "${key}": expected "<tenant>.wdN/<site>"`);
  return { host: `${m[1]}.${m[2]}.myworkdayjobs.com`, tenant: m[1], site: m[3] };
}

export function parseWorkday(body: string, key: string): RawJob[] {
  const { host, site } = workdayBoard(key);
  const data = JSON.parse(body) as { jobPostings?: any[] };
  return (data.jobPostings ?? []).map((j) => {
    const path = String(j.externalPath ?? '');
    // "3 Locations" says nothing; the path's first segment names the primary
    // office ("/job/SI---Ljubljana/Commercial-Manager_").
    let location = clean(j.locationsText);
    if (!location || /^\d+ Locations?$/i.test(location)) {
      location = clean((path.split('/')[2] ?? '').split('---').map((p) => p.replace(/-/g, ' ')).join(' - '));
    }
    return {
      externalId: path,
      title: clean(j.title),
      location: place(location),
      remote: isRemote(j.remoteType, location),
      workplace: clean(j.remoteType),
      department: '',
      url: `https://${host}/en-US/${site}${path}`,
      // postedOn is relative ("Posted 5 Days Ago"): first-seen time is better.
      postedAt: null,
    };
  });
}

/**
 * HiBob keys are the careers subdomain ("paysafe" for
 * paysafe.careers.hibob.com). The job-ad API answers 401 unless the same name
 * is sent in a `companyidentifier` header.
 */
export function parseHiBob(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { jobAdDetails?: any[] };
  return (data.jobAdDetails ?? []).map((j) => {
    // Sites read "Ireland - Dublin": country first, then the city.
    const [country, ...city] = clean(j.site).split(/\s+-\s+/);
    const location = place(city.length ? `${city.join(' - ')}, ${country}` : country || j.country);
    return {
      externalId: String(j.id),
      title: clean(j.title),
      location,
      remote: String(j.workspaceTypeId ?? '').toLowerCase() === 'remote',
      workplace: clean(j.workspaceTypeId),
      employment: clean(j.employmentType),
      department: clean(j.department),
      url: `https://${key}.careers.hibob.com/jobs/${j.id}`,
      postedAt: toDate(j.publishedAt),
    };
  });
}

/**
 * Jobvite keys are the board name ("pragmaticplay" for
 * jobs.jobvite.com/pragmaticplay). The jobs page is plain HTML with a table of
 * title and location; there is no department or date in it.
 */
export function parseJobvite(body: string, key: string): RawJob[] {
  const jobs: RawJob[] = [];
  const row = /<td class="jv-job-list-name">\s*<a href="([^"]+)">([\s\S]*?)<\/a>\s*<\/td>\s*<td class="jv-job-list-location">([\s\S]*?)<\/td>/g;
  for (const m of body.matchAll(row)) {
    const id = m[1].split('/job/')[1]?.split(/[/?#]/)[0];
    if (!id) continue;
    jobs.push({
      externalId: id,
      title: clean(decodeHtml(m[2])),
      location: place(decodeHtml(m[3])),
      remote: isRemote(m[3]),
      department: '',
      url: `https://jobs.jobvite.com/${key}/job/${id}`,
      postedAt: null,
    });
  }
  return jobs;
}

function decodeHtml(text: string): string {
  return text.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

/**
 * Comeet keys are "<company uid>/<token>", both read off the employer's own
 * careers page ("E2.001/2E1E…": the token is public, it ships in the page).
 */
export function cometBoard(key: string): { uid: string; token: string } {
  const m = /^([A-Za-z0-9.]+)\/([A-Za-z0-9]+)$/.exec(key);
  if (!m) throw new Error(`Bad Comeet key "${key}"`);
  return { uid: m[1], token: m[2] };
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
/** "RO" -> "Romania"; anything that is not a two-letter code comes back as is. */
function countryName(code: unknown): string {
  if (typeof code !== 'string' || !code) return '';
  try { return /^[A-Za-z]{2}$/.test(code) ? regionNames.of(code.toUpperCase()) ?? code : code; } catch { return code; }
}

export function parseComeet(body: string, key: string): RawJob[] {
  const { uid } = cometBoard(key);
  const data = JSON.parse(body) as any[];
  return (Array.isArray(data) ? data : []).map((j) => {
    const loc = j.location ?? {};
    return {
      externalId: String(j.uid),
      title: clean(j.name),
      location: place([loc.city, countryName(loc.country)].filter(Boolean).join(', ') || loc.name),
      remote: j.workplace_type === 'Remote' || loc.is_remote === true && j.workplace_type !== 'Hybrid' && j.workplace_type !== 'On-site',
      workplace: clean(j.workplace_type),
      employment: clean(j.employment_type),
      department: clean(j.department),
      // The employer's page is only a job link when it carries the position id.
      url: [j.url_active_page, j.url_comeet_hosted_page].find((u) => typeof u === 'string' && u.includes(String(j.uid))) ?? j.url_comeet_hosted_page ?? `https://www.comeet.com/jobs/${uid}/${j.uid}`,
      postedAt: null,
    };
  });
}

/**
 * Dayforce keys are "<client namespace>/<career site code>", e.g.
 * "rankgroup/CANDIDATEPORTAL" (from jobs.dayforcehcm.com/en-GB/rankgroup/CANDIDATEPORTAL).
 */
export function dayforceBoard(key: string): { ns: string; site: string } {
  const m = /^([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(key);
  if (!m) throw new Error(`Bad Dayforce key "${key}"`);
  return { ns: m[1], site: m[2] };
}

export function parseDayforce(body: string, key: string): RawJob[] {
  const { ns, site } = dayforceBoard(key);
  const data = JSON.parse(body) as { jobPostings?: any[] };
  return (data.jobPostings ?? []).map((j) => {
    // A venue ad can list many places; the sorted set is stable between reads.
    const places = [...new Set<string>((j.postingLocations ?? []).map((l: any) => [clean(l.cityName), countryName(l.isoCountryCode)].filter(Boolean).join(', ')).filter(Boolean))].sort();
    return {
      externalId: String(j.jobPostingId),
      title: clean(j.jobTitle),
      location: place(places.join(' / ')),
      remote: j.hasVirtualLocation === true,
      department: '',
      url: `https://jobs.dayforcehcm.com/en-GB/${ns}/${site}/jobs/${j.jobPostingId}`,
      postedAt: j.isEvergreen === true ? null : toDate(j.postingStartTimestampUTC),
    };
  });
}

/** Lever keys are the board slug, prefixed "eu:" for boards on Lever's EU cluster. */
export function leverUrl(key: string): string {
  const eu = key.startsWith('eu:');
  return `https://api.${eu ? 'eu.' : ''}lever.co/v0/postings/${enc(eu ? key.slice(3) : key)}?mode=json`;
}

/**
 * Teamtailor keys are the account subdomain ("kambi"), with a region when the
 * account lives outside the EU cluster ("swishanalytics.na"), or the full
 * host of a custom career domain ("careers.relax-gaming.com"), which serves
 * the same jobs.rss.
 */
export function teamtailorHost(key: string): string {
  if (!/^[a-z0-9.-]+$/i.test(key)) throw new Error(`Bad Teamtailor key "${key}"`);
  return /^[a-z0-9-]+(\.na)?$/i.test(key) ? `${key}.teamtailor.com` : key;
}

/**
 * SAP SuccessFactors career sites: the key is the site's host
 * ("jobs.igt.com"). Their JSON API wants the page's token, so this reads the
 * server-rendered search page (`/search/?q=&startrow=N`), which comes in two
 * layouts: table rows (`tr.data-row`, with a date) and tiles (`li.job-tile`,
 * no date). The id is the last number in the job's URL.
 */
export function successFactorsHost(key: string): string {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(key)) throw new Error(`Bad SuccessFactors key "${key}": expected the career site host`);
  return key.toLowerCase();
}

/** "Praha 2, CZ, 120 00" → "Praha 2, Czechia": postcodes out, the country code named. */
function successFactorsPlace(text: string): string {
  const parts = decodeHtml(clean(text)).replace(/\s*\+\d+ more.*$/i, '').split(',').map((p) => p.trim()).filter(Boolean);
  while (parts.length > 1 && /\d/.test(parts[parts.length - 1])) parts.pop(); // postcodes ("120 00", "EC2A 3B")
  const last = parts.length - 1;
  if (last >= 0 && /^[A-Z]{2}$/.test(parts[last])) parts[last] = countryName(parts[last]);
  return place(parts.join(', '));
}

export function parseSuccessFactors(body: string, key: string): RawJob[] {
  const host = successFactorsHost(key);
  const blocks = body.split(/<(?=tr class="data-row|li class="job-tile)/).slice(1);
  const jobs: RawJob[] = [];
  for (const b of blocks) {
    const link = /<a[^>]*class="jobTitle-link[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(b);
    const href = /<a[^>]*class="jobTitle-link[^"]*"[^>]*href="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*class="jobTitle-link/.exec(b);
    const path = href?.[1] ?? href?.[2] ?? /data-url="([^"]+)"/.exec(b)?.[1] ?? '';
    const id = /\/(\d+)\/?$/.exec(path)?.[1];
    if (!link || !id) continue;
    const location = /<span class="jobLocation">([\s\S]*?)<\/span>/.exec(b)?.[1] ?? /-desktop-section-location-value">([\s\S]*?)<\/div>/.exec(b)?.[1] ?? '';
    const date = /<span class="jobDate[^"]*">([\s\S]*?)<\/span>/.exec(b)?.[1];
    const title = decodeHtml(clean(link[1].replace(/<[^>]+>/g, ' ')));
    const loc = successFactorsPlace(location);
    jobs.push({
      externalId: id,
      title,
      location: loc,
      remote: isRemote(loc),
      department: '',
      url: `https://${host}${path.startsWith('/') ? '' : '/'}${path}`,
      // "Nov 19, 2026" is a calendar day: noon UTC keeps it on that day in Europe.
      postedAt: date ? toDate(`${clean(date)} 12:00 UTC`) : null,
    });
  }
  return jobs;
}

/** "Results 1 – 25 of 119" or "Showing 1 to 25 of 36 Jobs": the total, or 0. */
export function successFactorsTotal(body: string): number {
  const m = /of <b>(\d+)<\/b>|Showing \d+ to \d+ of (\d+)/.exec(body);
  return m ? Number(m[1] ?? m[2]) : 0;
}

/**
 * Recruitis keys are the careers subdomain ("allwyn" for
 * allwyn.jobs.recruitis.io). Locations are a comma list of cities, partly in
 * Czech ("Prague, London, Atény"): one place per city.
 */
export function parseRecruitis(body: string, key: string): RawJob[] {
  const data = JSON.parse(body) as { data?: any[] };
  return (data.data ?? []).map((j) => {
    const location = place(clean(j.location).split(',').map((p) => p.trim()).filter(Boolean).join(' / '));
    return {
      externalId: String(j.id ?? ''),
      title: clean(j.title),
      location,
      remote: isRemote(location),
      department: '',
      // The page answers to "<id>-<any slug>"; the slug is cosmetic.
      url: `https://jobs.recruitis.io/${enc(key)}/${enc(String(j.id ?? ''))}-${clean(j.title).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
      postedAt: toDate(j.postedAt),
    };
  });
}

/** Rippling keys are the board slug (ats.rippling.com/<slug>). The list has no dates. */
export function parseRippling(body: string): RawJob[] {
  const data = JSON.parse(body) as { items?: any[] };
  return (data.items ?? []).map((j) => {
    const locs = (Array.isArray(j.locations) ? j.locations : []) as any[];
    const location = place(locs.map((l) => [l.city, l.state, l.country].map(clean).filter(Boolean).join(', ') || clean(l.name)).filter(Boolean).join(' / '));
    return {
      externalId: String(j.id ?? ''),
      title: clean(j.name),
      location,
      remote: locs.some((l) => l.workplaceType === 'REMOTE') || isRemote(location),
      // Offices with different arrangements say nothing about the job as a whole.
      workplace: new Set(locs.map((l) => l.workplaceType)).size === 1 ? clean(locs[0]?.workplaceType) : '',
      department: clean(j.department?.name),
      url: clean(j.url),
      postedAt: null,
    };
  });
}

/**
 * Talentadore keys are an opaque board id read off the employer's page
 * ("rR1TqSR" for ELK Studios), so boards cannot be guessed. `updated` is the
 * only trustworthy date (`start_date` can be the request time); being later
 * than the real posting date, it never overstates a job's age.
 */
export function parseTalentadore(body: string): RawJob[] {
  const data = JSON.parse(body) as { jobs?: any[] };
  return (data.jobs ?? []).map((j) => {
    const location = place([j.city, j.country].map(clean).filter(Boolean).join(', ') || clean(j.location));
    return {
      externalId: String(j.id ?? ''),
      title: clean(j.name),
      location,
      remote: isRemote(location, j.name),
      department: clean(j.business_unit_name),
      url: clean(j.link),
      postedAt: toDate(j.updated),
    };
  });
}

/**
 * Factorial keys are the careers subdomain ("kwiff" for kwiff.factorial.com).
 * No feed: the careers page groups jobs under an office heading, each in an
 * `li.job-offer-item` with the job URL. No dates.
 */
export function parseFactorial(body: string): RawJob[] {
  const jobs: RawJob[] = [];
  for (const group of body.split(/data-target='job-filters\.officeGroup'/).slice(1)) {
    const office = decodeHtml(clean(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(group)?.[1] ?? ''));
    for (const item of group.split(/<li class='job-offer-item/).slice(1)) {
      const url = /data-job-postings-url='([^']+)'/.exec(item)?.[1] ?? '';
      const id = /-(\d+)$/.exec(url)?.[1];
      const cells = [...item.matchAll(/<div class="text-sm[^"]*">([\s\S]*?)<\/div>/g)].map((m) => decodeHtml(clean(m[1])));
      if (!id || !cells[0]) continue;
      jobs.push({
        externalId: id,
        title: cells[0],
        location: place(office),
        remote: /data-is-remote='true'/.test(item) || /^remote$/i.test(cells[2] ?? ''),
        department: cells[1] ?? '',
        url,
        postedAt: null,
      });
    }
  }
  return jobs;
}

/**
 * Prime Entertainment publishes its openings as server-rendered article cards
 * on its own careers site. The page only shows relative posting labels, so
 * keep postedAt unknown rather than deriving a timestamp from them.
 */
export function parsePrimeEntertainment(body: string): RawJob[] {
  const jobs: RawJob[] = [];
  for (const article of body.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)) {
    const card = article[1];
    const link = /<a\b[^>]*href="(\/jobs\/[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(card);
    if (!link) continue;
    const slug = link[1].split('/').pop() ?? '';
    const title = decodeHtml(clean(link[2]));
    const locationMatch = /<dt[^>]*>\s*Location\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i.exec(card);
    const location = place(decodeHtml(clean(locationMatch?.[1] ?? '')));
    const department = decodeHtml(clean(/<span class="rounded-full[^>]*>([\s\S]*?)<\/span>/i.exec(card)?.[1] ?? ''));
    const workTypeMatch = /<dt[^>]*>\s*Work type\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i.exec(card);
    const workType = decodeHtml(clean(workTypeMatch?.[1] ?? ''));
    if (!slug || !title || !location) continue;
    jobs.push({
      externalId: slug,
      title,
      location,
      remote: /remote/i.test(workType),
      workplace: clean(workType),
      department,
      url: `https://primeentgroup.com${link[1]}`,
      postedAt: null,
    });
  }
  return jobs;
}

export function factorialHost(key: string): string {
  if (!/^[a-z0-9-]+$/i.test(key)) throw new Error(`Bad Factorial key "${key}": expected the careers subdomain`);
  return `${key.toLowerCase()}.factorial.com`;
}

const single = (kind: string, url: (key: string) => string, parse: (body: string, key: string) => RawJob[], init?: (key: string) => FetchInit): Adapter => ({
  kind,
  async fetch(key, get) {
    const body = await get(url(key), init?.(key));
    return { body, jobs: parse(body, key) };
  },
});

export const ADAPTERS: Record<string, Adapter> = {
  greenhouse: single('greenhouse', (k) => `https://boards-api.greenhouse.io/v1/boards/${enc(k)}/jobs`, parseGreenhouse),
  lever: single('lever', leverUrl, parseLever),
  ashby: single('ashby', (k) => `https://api.ashbyhq.com/posting-api/job-board/${enc(k)}`, parseAshby),
  recruitee: single('recruitee', (k) => `https://${enc(k)}.recruitee.com/api/offers/`, parseRecruitee),
  personio: single('personio', (k) => `https://${enc(k)}.jobs.personio.de/xml`, parsePersonio),
  teamtailor: single('teamtailor', (k) => `https://${teamtailorHost(k)}/jobs.rss`, parseTeamtailor),
  bamboohr: single('bamboohr', (k) => `https://${enc(k)}.bamboohr.com/careers/list`, parseBambooHr),
  // An unknown Pinpoint subdomain answers with Pinpoint's demo board, not a
  // 404: check the company name on the first run.
  breezy: single('breezy', (k) => `https://${enc(k)}.breezy.hr/json`, parseBreezy),
  hibob: single('hibob', (k) => `https://${enc(k)}.careers.hibob.com/api/job-ad`, parseHiBob, (k) => ({ headers: { companyidentifier: k } })),
  jobvite: single('jobvite', (k) => `https://jobs.jobvite.com/${enc(k)}/jobs`, parseJobvite),
  comeet: single('comeet', (k) => { const { uid, token } = cometBoard(k); return `https://www.comeet.co/careers-api/2.0/company/${enc(uid)}/positions?token=${enc(token)}&details=false`; }, parseComeet),
  dayforce: {
    kind: 'dayforce',
    async fetch(key, get) {
      // The search API answers 403 without a session cookie and the matching
      // CSRF token. Pages of 25; `maxCount` is the total.
      const { ns, site } = dayforceBoard(key);
      const jar = new Map<string, string>();
      const { csrfToken } = JSON.parse(await get('https://jobs.dayforcehcm.com/api/auth/csrf', { jar })) as { csrfToken?: string };
      if (!csrfToken) throw new Error('Dayforce gave no CSRF token');
      const headers = { 'x-csrf-token': csrfToken, referer: `https://jobs.dayforcehcm.com/en-GB/${ns}/${site}` };
      const bodies: string[] = [];
      const jobs: RawJob[] = [];
      for (let page = 0; page < 40; page++) {
        const body = await get(`https://jobs.dayforcehcm.com/api/geo/${enc(ns)}/jobposting/search`, {
          method: 'POST',
          body: JSON.stringify({ clientNamespace: ns, jobBoardCode: site, cultureCode: 'en-GB', distanceUnit: 0, exactLocationOnly: false, paginationStart: jobs.length }),
          headers,
          jar,
        });
        bodies.push(body);
        const batch = parseDayforce(body, key);
        jobs.push(...batch);
        const total = (JSON.parse(body) as { maxCount?: number }).maxCount ?? 0;
        if (!batch.length || jobs.length >= total) break;
      }
      return { body: bodies.join('\n'), jobs };
    },
  },
  successfactors: {
    kind: 'successfactors',
    async fetch(key, get) {
      // Pages of 10 or 25 depending on the site: step by what came back.
      const host = successFactorsHost(key);
      const bodies: string[] = [];
      const jobs: RawJob[] = [];
      for (let page = 0; page < 40; page++) {
        const body = await get(`https://${host}/search/?q=&startrow=${jobs.length}`);
        bodies.push(body);
        const batch = parseSuccessFactors(body, key);
        jobs.push(...batch);
        if (!batch.length || jobs.length >= successFactorsTotal(body)) break;
      }
      return { body: bodies.join('\n'), jobs };
    },
  },
  recruitis: single('recruitis', (k) => `https://${enc(k)}.jobs.recruitis.io/api/jobs?limit=200`, parseRecruitis),
  // 1000 per page is what the board's own page allows; boards are small.
  rippling: single('rippling', (k) => `https://ats.rippling.com/api/v2/board/${enc(k)}/jobs?page=0&pageSize=1000`, parseRippling),
  talentadore: single('talentadore', (k) => `https://ats.talentadore.com/positions/${enc(k)}/json?v=2`, parseTalentadore),
  factorial: single('factorial', (k) => `https://${factorialHost(k)}/`, parseFactorial),
  prime_entertainment: single('prime_entertainment', () => 'https://primeentgroup.com/jobs', parsePrimeEntertainment),
  pinpoint: single('pinpoint', (k) => `https://${enc(k)}.pinpointhq.com/postings.json`, parsePinpoint),
  // Undocumented endpoint, rate-limited by Cloudflare: expect failures.
  workable: { ...single('workable', (k) => `https://apply.workable.com/api/v1/widget/accounts/${enc(k)}`, parseWorkable), proxied: true },
  // Workday answers Node's fetch with 429 from the Pi (curl gets 200): see http.ts.
  workday: {
    kind: 'workday',
    chrome: true,
    async fetch(key, get) {
      // 20 per page is the API maximum. `total` is only filled on the first
      // page, so stop on a short page; 50 pages is a safety net.
      const { host, tenant, site } = workdayBoard(key);
      const bodies: string[] = [];
      const jobs: RawJob[] = [];
      for (let page = 0; page < 50; page++) {
        const body = await get(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, {
          method: 'POST',
          body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: page * 20, searchText: '' }),
        });
        bodies.push(body);
        const batch = parseWorkday(body, key);
        jobs.push(...batch);
        if (batch.length < 20) break;
      }
      return { body: bodies.join('\n'), jobs };
    },
  },
  smartrecruiters: {
    kind: 'smartrecruiters',
    async fetch(key, get) {
      // 100 per page is the API maximum; stop at 20 pages as a safety net.
      const bodies: string[] = [];
      const jobs: RawJob[] = [];
      for (let page = 0; page < 20; page++) {
        const body = await get(`https://api.smartrecruiters.com/v1/companies/${enc(key)}/postings?limit=100&offset=${page * 100}`);
        bodies.push(body);
        const batch = parseSmartRecruiters(body, key);
        jobs.push(...batch);
        const total = (JSON.parse(body) as { totalFound?: number }).totalFound ?? 0;
        if (batch.length < 100 || jobs.length >= total) break;
      }
      return { body: bodies.join('\n'), jobs };
    },
  },
};

export const ADAPTER_KINDS = Object.keys(ADAPTERS);
