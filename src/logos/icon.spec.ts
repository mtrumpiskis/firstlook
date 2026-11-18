import { describe, expect, it } from 'vitest';
import { findLogo, iconCandidates, imageType, imageWidth, type FetchBytes } from './icon.js';
import { fetchPublicBytes, isPublicHttpUrl } from './logos.service.js';

const png = (width: number, size = 200) => {
  const b = new Uint8Array(size);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(b.buffer).setUint32(16, width);
  return b;
};

describe('iconCandidates', () => {
  it('ranks apple touch icons first, then large and SVG icons, then the conventional paths', () => {
    const html = `
      <link rel="icon" href="/favicon-32x32.png" sizes="32x32">
      <link rel='shortcut icon' href='/favicon.ico'>
      <link href="https://cdn.example.com/icon.svg" rel="icon" type="image/svg+xml">
      <link rel="apple-touch-icon" sizes="180x180" href="/apple.png?v&#x3D;2">
      <link rel="stylesheet" href="/site.css">
      <link rel="icon" href="data:image/png;base64,AAAA">`;
    expect(iconCandidates(html, 'https://www.example.com/en/')).toEqual([
      'https://www.example.com/apple.png?v=2',
      'https://cdn.example.com/icon.svg',
      'https://www.example.com/favicon-32x32.png',
      'https://www.example.com/favicon.ico',
      'https://www.example.com/apple-touch-icon.png',
    ]);
  });

  it('falls back to the conventional paths when the page declares nothing', () => {
    expect(iconCandidates('', 'https://example.com/')).toEqual(['https://example.com/apple-touch-icon.png', 'https://example.com/favicon.ico']);
  });
});

describe('imageType and imageWidth', () => {
  it('accepts image types, sniffs ICO and PNG sent as octet-stream, rejects HTML', () => {
    expect(imageType('image/png; charset=binary', png(32))).toBe('image/png');
    expect(imageType('image/vnd.microsoft.icon', new Uint8Array(10))).toBe('image/x-icon');
    expect(imageType('application/octet-stream', new Uint8Array([0, 0, 1, 0, 1, 0]))).toBe('image/x-icon');
    expect(imageType('application/octet-stream', png(32))).toBe('image/png');
    expect(imageType('text/html', new TextEncoder().encode('<html>'))).toBeNull();
  });

  it('reads PNG width and the largest ICO entry (0 means 256)', () => {
    expect(imageWidth('image/png', png(180))).toBe(180);
    const ico = new Uint8Array(6 + 32);
    ico.set([0, 0, 1, 0, 2, 0]);
    ico[6] = 16;
    ico[22] = 0;
    expect(imageWidth('image/x-icon', ico)).toBe(256);
    expect(imageWidth('image/svg+xml', new Uint8Array(200))).toBe(0);
  });
});

describe('findLogo', () => {
  const site = (files: Record<string, Uint8Array | string>): FetchBytes => async (url) => {
    const f = files[url];
    if (f === undefined) return null;
    return typeof f === 'string'
      ? { contentType: 'text/html', body: new TextEncoder().encode(f), url }
      : { contentType: 'image/png', body: f, url };
  };

  it('takes the first sharp icon', async () => {
    const logo = await findLogo('example.com', site({
      'https://example.com/': '<link rel="apple-touch-icon" href="/a.png"><link rel="icon" href="/b.png">',
      'https://example.com/a.png': png(180),
      'https://example.com/b.png': png(512),
    }));
    expect(logo?.url).toBe('https://example.com/a.png');
  });

  it('keeps the widest small icon when nothing sharp exists, and ignores tiny ones', async () => {
    const logo = await findLogo('example.com', site({
      'https://example.com/': '<link rel="icon" href="/16.png"><link rel="icon" href="/48.png" sizes="48x48">',
      'https://example.com/16.png': png(16),
      'https://example.com/48.png': png(48),
    }));
    expect(logo?.url).toBe('https://example.com/48.png');
    const none = await findLogo('example.com', site({ 'https://example.com/favicon.ico': png(16) }));
    expect(none).toBeNull();
  });

  it("uses Google's favicon service when the site blocks us", async () => {
    const logo = await findLogo('blocked.com', site({ 'https://www.google.com/s2/favicons?domain=blocked.com&sz=128': png(128) }));
    expect(logo?.url).toContain('google.com/s2/favicons');
  });
});

describe('isPublicHttpUrl', () => {
  it('blocks local and non-http targets', () => {
    expect(isPublicHttpUrl('https://cdn.example.com/a.png')).toBe(true);
    for (const u of ['http://localhost/a.png', 'http://127.0.0.1/a', 'http://[::1]/a', 'http://192.168.1.2/a', 'http://db:5432/', 'file:///etc/passwd', 'http://pi.local/a']) {
      expect(isPublicHttpUrl(u)).toBe(false);
    }
  });
});

describe('fetchPublicBytes', () => {
  const server = (routes: Record<string, () => Response>) => {
    const asked: string[] = [];
    const fetchImpl = (async (url: string) => {
      asked.push(url);
      return routes[url]?.() ?? new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    return { asked, fetchImpl };
  };
  const redirect = (location: string) => () => new Response(null, { status: 302, headers: { location } });

  it('follows redirects between public hosts and reports the final URL', async () => {
    const { fetchImpl } = server({
      'https://example.com/': redirect('https://www.example.com/home'),
      'https://www.example.com/home': redirect('/en'),
      'https://www.example.com/en': () => new Response('hello', { headers: { 'content-type': 'text/html' } }),
    });
    const res = await fetchPublicBytes('https://example.com/', fetchImpl);
    expect(res?.url).toBe('https://www.example.com/en');
    expect(new TextDecoder().decode(res!.body)).toBe('hello');
  });

  it('never requests a private address a public page redirects to', async () => {
    for (const target of ['http://127.0.0.1:5434/', 'http://192.168.1.1/admin', 'http://localhost/', 'file:///etc/passwd']) {
      const { asked, fetchImpl } = server({ 'https://example.com/': redirect(target) });
      expect(await fetchPublicBytes('https://example.com/', fetchImpl)).toBeNull();
      expect(asked).toEqual(['https://example.com/']);
    }
  });

  it('gives up on a redirect loop', async () => {
    const { asked, fetchImpl } = server({ 'https://example.com/': redirect('https://example.com/') });
    expect(await fetchPublicBytes('https://example.com/', fetchImpl)).toBeNull();
    expect(asked).toHaveLength(6);
  });

  it('stops reading a body that is too large, with or without content-length', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    const chunked = () => new Response(new ReadableStream({ start(c) { c.enqueue(big); c.close(); } }));
    const declared = () => new Response('x', { headers: { 'content-length': String(big.length) } });
    for (const route of [chunked, declared]) {
      const { fetchImpl } = server({ 'https://example.com/big': route });
      expect(await fetchPublicBytes('https://example.com/big', fetchImpl)).toBeNull();
    }
  });

  it('returns null for an error status', async () => {
    expect(await fetchPublicBytes('https://example.com/missing', server({}).fetchImpl)).toBeNull();
  });
});
