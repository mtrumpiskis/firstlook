// Where each hiring system publishes one job's full description, and how to
// turn that response into plain text. Pure: the service does the fetching.
import { XMLParser } from 'fast-xml-parser';
import { teamtailorHost, workdayBoard } from '../collect/adapters/index.js';

const enc = encodeURIComponent;

/** Descriptions shorter than this are a broken page, not a job ad. */
export const MIN_DESCRIPTION_CHARS = 200;
/** A generic page read can drag in navigation and footers; cap what we send on. */
export const MAX_DESCRIPTION_CHARS = 40_000;

export interface DescriptionRequest {
  url: string;
  /** Goes through the scraper proxy (same hosts as the collector's proxied adapters). */
  proxied?: boolean;
  /** Sent with a Chrome fingerprint, directly (same hosts as the collector's `chrome` adapters). */
  chrome?: boolean;
  /** Extra request headers (HiBob). */
  headers?: Record<string, string>;
  /** Response body to plain-text description ('' when the job is not in it). */
  extract: (body: string) => string;
}

export interface JobRef {
  kind: string;
  key: string;
  externalId: string;
  url: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const code = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** HTML read for a description; anything beyond is navigation, footers or junk. */
export const MAX_HTML_CHARS = 2_000_000;

const DROPPED_BLOCKS = /<(script|style|noscript|svg|head|nav|footer)\b/gi;

/**
 * Removes <script>...</script> and the like, and comments, in one forward
 * pass. A lazy regex over the whole page goes quadratic on HTML full of
 * unclosed openers; this never rescans. An unclosed block drops the rest.
 */
function dropBlocks(html: string): string {
  const lower = html.toLowerCase();
  let out = '';
  let at = 0;
  // Next opener of each kind at or after `at`, found once and reused until passed.
  let block: RegExpExecArray | null | undefined;
  let comment: number | undefined;
  while (at < html.length) {
    if (block !== null && (block === undefined || block.index < at)) {
      DROPPED_BLOCKS.lastIndex = at;
      block = DROPPED_BLOCKS.exec(html);
    }
    if (comment !== -1 && (comment === undefined || comment < at)) comment = lower.indexOf('<!--', at);
    const blockAt = block ? block.index : -1;
    const isComment = comment !== -1 && (blockAt < 0 || comment! < blockAt);
    const next = isComment ? comment! : blockAt;
    if (next < 0) { out += html.slice(at); break; }
    out += html.slice(at, next) + ' ';
    const end = isComment ? closeAt(lower, '-->', next + 4) : closeAt(lower, `</${block![1].toLowerCase()}`, next + 1, true);
    if (end < 0) break;
    at = end;
  }
  return out;
}

/** Index just past the closer (and its ">" for a tag), or -1. `</head` must not match `</header>`. */
function closeAt(lower: string, closer: string, from: number, tag = false): number {
  for (let i = lower.indexOf(closer, from); i >= 0; i = lower.indexOf(closer, i + 1)) {
    const after = i + closer.length;
    if (!tag) return after;
    if (/[a-z0-9]/.test(lower[after] ?? '')) continue;
    const gt = lower.indexOf('>', after);
    return gt < 0 ? -1 : gt + 1;
  }
  return -1;
}

/** HTML to readable text: block elements become line breaks, list items "- " lines. */
export function htmlToText(html: string): string {
  return decodeEntities(
    dropBlocks(html.length > MAX_HTML_CHARS ? html.slice(0, MAX_HTML_CHARS) : html)
      .replace(/<li\b[^<>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section|article|header)>/gi, '\n')
      // [^<>], not [^>]: a stray "<" must not make every later "<" rescan to the end.
      .replace(/<[^<>]+>/g, ' '),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const join = (...parts: (string | null | undefined)[]) => parts.map((p) => (p ?? '').trim()).filter(Boolean).join('\n\n');
const titled = (title: unknown, html: unknown) => (typeof html === 'string' && html.trim() ? join(typeof title === 'string' ? title : '', htmlToText(html)) : '');

const xml = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, isArray: (name) => ['position', 'item', 'jobDescription'].includes(name) });

/** The request that fetches this job's description, by hiring system. */
export function descriptionRequest(job: JobRef): DescriptionRequest {
  const { kind, key, externalId: id } = job;
  switch (kind) {
    case 'greenhouse':
      // `content` is HTML escaped once more as text.
      return {
        url: `https://boards-api.greenhouse.io/v1/boards/${enc(key)}/jobs/${enc(id)}`,
        extract: (body) => htmlToText(decodeEntities(String((JSON.parse(body) as { content?: string }).content ?? ''))),
      };
    case 'lever': {
      const eu = key.startsWith('eu:');
      return {
        url: `https://api.${eu ? 'eu.' : ''}lever.co/v0/postings/${enc(eu ? key.slice(3) : key)}/${enc(id)}`,
        extract: (body) => {
          const j = JSON.parse(body) as { descriptionPlain?: string; lists?: { text?: string; content?: string }[]; additionalPlain?: string };
          return join(j.descriptionPlain, ...(j.lists ?? []).map((l) => titled(l.text, l.content)), j.additionalPlain);
        },
      };
    }
    case 'ashby':
      return {
        url: `https://api.ashbyhq.com/posting-api/job-board/${enc(key)}`,
        extract: (body) => {
          const j = ((JSON.parse(body) as { jobs?: any[] }).jobs ?? []).find((x) => String(x.id) === id);
          return j ? String(j.descriptionPlain || htmlToText(String(j.descriptionHtml ?? ''))) : '';
        },
      };
    case 'smartrecruiters':
      return {
        url: `https://api.smartrecruiters.com/v1/companies/${enc(key)}/postings/${enc(id)}`,
        extract: (body) => {
          const s = (JSON.parse(body) as { jobAd?: { sections?: Record<string, { title?: string; text?: string }> } }).jobAd?.sections ?? {};
          return join(...['jobDescription', 'qualifications', 'additionalInformation', 'companyDescription'].map((k) => titled(s[k]?.title, s[k]?.text)));
        },
      };
    case 'recruitee':
      return {
        url: `https://${enc(key)}.recruitee.com/api/offers/${enc(id)}`,
        extract: (body) => {
          const o = (JSON.parse(body) as { offer?: { description?: string; requirements?: string } }).offer ?? {};
          return join(htmlToText(o.description ?? ''), htmlToText(o.requirements ?? ''));
        },
      };
    case 'personio':
      return {
        url: `https://${enc(key)}.jobs.personio.de/xml`,
        extract: (body) => {
          const positions: any[] = (xml.parse(body) as { 'workzag-jobs'?: { position?: any[] } })['workzag-jobs']?.position ?? [];
          const p = positions.find((x) => String(x.id) === id);
          const parts: any[] = p?.jobDescriptions?.jobDescription ?? [];
          return join(...parts.map((d) => titled(d.name, String(d.value ?? ''))));
        },
      };
    case 'teamtailor':
      return {
        url: `https://${teamtailorHost(key)}/jobs.rss`,
        extract: (body) => {
          const items: any[] = (xml.parse(body) as { rss?: { channel?: { item?: any[] } } }).rss?.channel?.item ?? [];
          const item = items.find((x) => String(x.guid) === id);
          return item ? htmlToText(String(item.description ?? '')) : '';
        },
      };
    case 'workable':
      // Not verified from the mini (Workable answers 429 here); prod goes through WARP.
      return {
        url: `https://apply.workable.com/api/v2/accounts/${enc(key)}/jobs/${enc(id)}`,
        proxied: true,
        extract: (body) => {
          const j = JSON.parse(body) as { description?: string; requirements?: string; benefits?: string };
          return join(htmlToText(j.description ?? ''), titled('Requirements', j.requirements), titled('Benefits', j.benefits));
        },
      };
    case 'bamboohr':
      return {
        url: `https://${enc(key)}.bamboohr.com/careers/${enc(id)}/detail`,
        extract: (body) => htmlToText(String((JSON.parse(body) as { result?: { jobOpening?: { description?: string } } }).result?.jobOpening?.description ?? '')),
      };
    case 'pinpoint':
      return {
        url: `https://${enc(key)}.pinpointhq.com/postings.json`,
        extract: (body) => {
          const j = ((JSON.parse(body) as { data?: any[] }).data ?? []).find((x) => String(x.id) === id);
          if (!j) return '';
          return join(
            htmlToText(String(j.description ?? '')),
            titled(j.key_responsibilities_header || 'Responsibilities', j.key_responsibilities),
            titled(j.skills_knowledge_expertise_header || 'Skills', j.skills_knowledge_expertise),
            titled(j.benefits_header || 'Benefits', j.benefits),
          );
        },
      };
    case 'workday': {
      const { host, tenant, site } = workdayBoard(key);
      return {
        url: `https://${host}/wday/cxs/${tenant}/${site}${id}`,
        chrome: true,
        extract: (body) => htmlToText(String((JSON.parse(body) as { jobPostingInfo?: { jobDescription?: string } }).jobPostingInfo?.jobDescription ?? '')),
      };
    }
    case 'hibob':
      return {
        url: `https://${enc(key)}.careers.hibob.com/api/job-ad`,
        headers: { companyidentifier: key },
        extract: (body) => {
          const j = ((JSON.parse(body) as { jobAdDetails?: any[] }).jobAdDetails ?? []).find((x) => String(x.id) === id);
          if (!j) return '';
          return join(htmlToText(String(j.description ?? '')), titled('Requirements', j.requirements), titled('Responsibilities', j.responsibilities), titled('Benefits', j.benefits));
        },
      };
    case 'jobvite':
      return { url: job.url, extract: (body) => htmlToText(sliceFrom(body, 'class="jv-job-detail-description"', ['class="jv-job-detail-footer', '<footer'])) };
    case 'comeet': {
      const m = /^([A-Za-z0-9.]+)\/([A-Za-z0-9]+)$/.exec(key);
      return {
        url: `https://www.comeet.co/careers-api/2.0/company/${enc(m?.[1] ?? '')}/positions/${enc(id)}?token=${enc(m?.[2] ?? '')}&details=true`,
        extract: (body) => join(...((JSON.parse(body) as { details?: { name?: string; value?: string }[] }).details ?? []).map((d) => titled(d.name, d.value))),
      };
    }
    case 'dayforce':
      // The page is server-rendered Next.js; the ad sits in its __NEXT_DATA__ JSON.
      return {
        url: job.url,
        extract: (body) => {
          const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(body)?.[1];
          if (!json) return '';
          try {
            return htmlToText(String((JSON.parse(json) as any).props?.pageProps?.jobData?.jobPostingContent?.jobDescription ?? ''));
          } catch { return ''; }
        },
      };
    case 'successfactors':
      return { url: job.url, extract: (body) => htmlToText(sliceFrom(body, 'class="jobdescription"', ['applylink', 'id="similar-jobs'])) };
    case 'recruitis':
      return {
        url: `https://${enc(key)}.jobs.recruitis.io/api/jobs?id=${enc(id)}`,
        extract: (body) => {
          const d = (JSON.parse(body) as { data?: any }).data;
          return htmlToText(String((Array.isArray(d) ? d[0] : d)?.description ?? ''));
        },
      };
    case 'rippling':
      // Server-rendered Next.js: the ad is in __NEXT_DATA__, as "role" (and "company" boilerplate).
      return {
        url: job.url,
        extract: (body) => {
          const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(body)?.[1];
          if (!json) return '';
          try {
            return htmlToText(String((JSON.parse(json) as any).props?.pageProps?.apiData?.jobPost?.description?.role ?? ''));
          } catch { return ''; }
        },
      };
    case 'talentadore':
      // The board's JSON carries every description: pick this job's.
      return {
        url: `https://ats.talentadore.com/positions/${enc(key)}/json?v=2`,
        extract: (body) => htmlToText(String(((JSON.parse(body) as { jobs?: any[] }).jobs ?? []).find((j) => String(j.id) === id)?.description_html ?? '')),
      };
    case 'breezy':
      return { url: job.url, extract: (body) => htmlToText(sliceFrom(body, 'class="description"', ['class="apply', '<footer'])) };
    default:
      // Unknown or page sources: the whole page, minus scripts and chrome.
      return { url: job.url, extract: (body) => htmlToText(sliceFrom(body, '<body', [])) };
  }
}

function sliceFrom(html: string, start: string, ends: string[]): string {
  // Markers sit inside tags (class="..."): cut at the tag's opening "<".
  const i = html.indexOf(start);
  const from = i >= 0 ? html.slice(Math.max(0, html.lastIndexOf('<', i))) : html;
  const cut = ends.map((e) => from.indexOf(e, 1)).filter((n) => n > 0).map((n) => from.lastIndexOf('<', n));
  return cut.length ? from.slice(0, Math.min(...cut)) : from;
}

/** The extracted text if it looks like a job ad, else null. */
export function usableDescription(text: string): string | null {
  const t = text.trim();
  if (t.length < MIN_DESCRIPTION_CHARS) return null;
  return t.length > MAX_DESCRIPTION_CHARS ? t.slice(0, MAX_DESCRIPTION_CHARS) : t;
}
