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

const single = (kind: string, url: (key: string) => string, parse: (body: string, key: string) => RawJob[]): Adapter => ({
  kind,
  async fetch(key, get) {
    const body = await get(url(key));
    return { body, jobs: parse(body, key) };
  },
});

export const ADAPTERS: Record<string, Adapter> = {
  greenhouse: single('greenhouse', (k) => `https://boards-api.greenhouse.io/v1/boards/${enc(k)}/jobs`, parseGreenhouse),
  lever: single('lever', (k) => `https://api.lever.co/v0/postings/${enc(k)}?mode=json`, parseLever),
  ashby: single('ashby', (k) => `https://api.ashbyhq.com/posting-api/job-board/${enc(k)}`, parseAshby),
  recruitee: single('recruitee', (k) => `https://${enc(k)}.recruitee.com/api/offers/`, parseRecruitee),
  personio: single('personio', (k) => `https://${enc(k)}.jobs.personio.de/xml`, parsePersonio),
  teamtailor: single('teamtailor', (k) => `https://${enc(k)}.teamtailor.com/jobs.rss`, parseTeamtailor),
  // Undocumented endpoint, rate-limited by Cloudflare: expect failures.
  workable: single('workable', (k) => `https://apply.workable.com/api/v1/widget/accounts/${enc(k)}`, parseWorkable),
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
