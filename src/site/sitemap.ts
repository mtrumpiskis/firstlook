// The sitemap: static pages, landing pages, companies and every open job.
import { jobPath, SITE_URL } from './seo.js';

interface Entry { path: string; lastmod: Date | null }

export interface SitemapInput {
  static: string[];
  landings: Entry[];
  companies: Entry[];
  jobs: { id: string; title: string; company: string; lastEventAt: Date | string }[];
}

const xmlEscape = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function url(path: string, lastmod?: Date | null): string {
  return `  <url><loc>${xmlEscape(SITE_URL + path)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ''}</url>`;
}

export function sitemapXml(input: SitemapInput): string {
  const lines = [
    ...input.static.map((p) => url(p)),
    ...input.landings.map((e) => url(e.path, e.lastmod)),
    ...input.companies.map((e) => url(e.path, e.lastmod)),
    ...input.jobs.map((j) => url(jobPath(j), new Date(j.lastEventAt))),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`;
}
