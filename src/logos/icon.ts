// Pure helpers for finding a company's logo. The service fetches the
// homepage, asks iconCandidates() where the icons are, and keeps the first
// URL that returns an acceptable image.

export const MAX_LOGO_BYTES = 256 * 1024;

const IMAGE_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml',
  'image/x-icon', 'image/vnd.microsoft.icon', 'image/ico',
]);

/** The normalised image type, or null if we would not serve it. */
export function imageType(contentType: string | null, bytes: Uint8Array): string | null {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  if (IMAGE_TYPES.has(type)) return type === 'image/ico' || type === 'image/vnd.microsoft.icon' ? 'image/x-icon' : type;
  // Plenty of servers send favicon.ico as octet-stream or text/plain.
  if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) return 'image/x-icon';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  return null;
}

interface Icon { url: string; score: number }

const attr = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(2).find((v) => v !== undefined) ?? null;

/**
 * Icon URLs declared in a homepage, best first, then the conventional
 * fallbacks. Apple touch icons win: they are square, at least 180px and
 * usually the brand mark on a solid background, which reads well at 42px.
 */
export function iconCandidates(html: string, pageUrl: string): string[] {
  const icons: Icon[] = [];
  for (const [tag] of html.matchAll(/<link\b[^<>]*>/gi)) {
    const rel = attr(tag, 'rel')?.toLowerCase().split(/\s+/) ?? [];
    const href = attr(tag, 'href');
    if (!href || href.startsWith('data:')) continue;
    let url: string;
    try { url = new URL(decode(href), pageUrl).href; } catch { continue; }
    if (!/^https?:/.test(url)) continue;
    const size = Math.max(0, ...(attr(tag, 'sizes') ?? '').split(/\s+/).map((s) => Number.parseInt(s, 10) || 0));
    const svg = /\.svg(\?|$)/i.test(url) || attr(tag, 'type') === 'image/svg+xml';
    if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) icons.push({ url, score: 3000 + (size || 180) });
    else if (rel.includes('icon')) icons.push({ url, score: (svg ? 1000 : 0) + (size || (svg ? 0 : 16)) });
  }
  const origin = new URL(pageUrl).origin;
  const seen = new Set<string>();
  return [...icons.sort((a, b) => b.score - a.score).map((i) => i.url), `${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`]
    .filter((u) => !seen.has(u) && seen.add(u));
}

const decode = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');

/** Google's favicon service, the last resort for sites that block bots. */
export const googleFavicon = (domain: string) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;

/** Pixel width of a PNG or ICO (largest entry), or 0 when unknown (SVG, JPEG...). */
export function imageWidth(type: string, b: Uint8Array): number {
  if (type === 'image/png' && b.length >= 24) return ((b[16]! << 24) | (b[17]! << 16) | (b[18]! << 8) | b[19]!) >>> 0;
  if (type === 'image/x-icon' && b.length >= 6) {
    let max = 0;
    const count = b[4]! | (b[5]! << 8);
    for (let i = 0; i < count && 6 + i * 16 < b.length; i++) max = Math.max(max, b[6 + i * 16] || 256);
    return max;
  }
  return 0;
}

export interface Logo { contentType: string; body: Uint8Array; url: string }
export type FetchBytes = (url: string) => Promise<{ contentType: string | null; body: Uint8Array; url: string } | null>;

/** Below SHARP_PX a favicon looks soft in the 42px tile, so keep looking; below MIN_PX initials look better. */
const SHARP_PX = 64;
const MIN_PX = 32;

/**
 * Finds the best logo for a domain: icons declared on the homepage, the
 * conventional paths, then Google's favicon service. Takes the first sharp
 * image (SVG, or at least 64px); otherwise the widest one of at least 32px.
 */
export async function findLogo(domain: string, fetchBytes: FetchBytes): Promise<Logo | null> {
  const home = await fetchBytes(`https://${domain}/`).catch(() => null);
  const pageUrl = home?.url ?? `https://${domain}/`;
  const html = home ? new TextDecoder().decode(home.body.subarray(0, 512 * 1024)) : '';
  let best: (Logo & { width: number }) | null = null;
  for (const url of [...iconCandidates(html, pageUrl), googleFavicon(domain)]) {
    const res = await fetchBytes(url).catch(() => null);
    if (!res || res.body.length < 100 || res.body.length > MAX_LOGO_BYTES) continue;
    const contentType = imageType(res.contentType, res.body);
    if (!contentType) continue;
    const width = imageWidth(contentType, res.body);
    const logo = { contentType, body: res.body, url };
    if (width === 0 || width >= SHARP_PX) return logo;
    if (width >= MIN_PX && (!best || width > best.width)) best = { ...logo, width };
  }
  return best && { contentType: best.contentType, body: best.body, url: best.url };
}
