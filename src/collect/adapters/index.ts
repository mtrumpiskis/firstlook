import { XMLParser } from 'fast-xml-parser';
import { clean, place, toDate, type Adapter, type RawJob } from '../types.js';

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
    department: clean(j.department),
    url: `https://${key}.jobs.personio.de/job/${j.id}`,
    postedAt: toDate(j.createdAt),
  }));
}

export function parseTeamtailor(body: string): RawJob[] {
  const data = xml.parse(body) as { rss?: { channel?: { item?: any[] } } };
  return (data.rss?.channel?.item ?? []).map((j) => {
    const locs: any[] = j.locations?.location ?? [];
    const location = place(locs.map((l) => clean(l.name)).filter(Boolean).join(' / '));
    return {
      externalId: String(j.guid),
      title: clean(j.title),
      location,
      remote: j.remoteStatus === 'fully' || isRemote(location),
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
      department: '',
      url: `https://${host}/en-US/${site}${path}`,
      // postedOn is relative ("Posted 5 Days Ago"): first-seen time is better.
      postedAt: null,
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

const single = (kind: string, url: (key: string) => string, parse: (body: string, key: string) => RawJob[]): Adapter => ({
  kind,
  async fetch(key, get) {
    const body = await get(url(key));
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
  pinpoint: single('pinpoint', (k) => `https://${enc(k)}.pinpointhq.com/postings.json`, parsePinpoint),
  // Undocumented endpoint, rate-limited by Cloudflare: expect failures.
  workable: { ...single('workable', (k) => `https://apply.workable.com/api/v1/widget/accounts/${enc(k)}`, parseWorkable), proxied: true },
  workday: {
    kind: 'workday',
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
