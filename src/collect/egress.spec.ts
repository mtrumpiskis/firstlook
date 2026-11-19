import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { guardedFetch, isPublicAddress, publicFetch, publicLookup } from './egress.js';
import { makeFetcher } from './http.js';

describe('isPublicAddress', () => {
  it('refuses loopback, private, link-local, CGNAT and reserved ranges, v4 and v6', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.17.0.2', '192.168.1.10', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
      '::1', '::', 'fe80::1', 'fd12:3456::1', '::ffff:127.0.0.1', '::ffff:192.168.1.1', 'not-an-ip']) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });
  it('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '104.16.1.1', '2606:4700::1111', '::ffff:8.8.8.8']) expect(isPublicAddress(ip), ip).toBe(true);
  });
});

describe('publicLookup', () => {
  const resolver = (addresses: { address: string; family: number }[]) =>
    ((_host: string, _opts: unknown, cb: (err: null, a: typeof addresses) => void) => cb(null, addresses)) as never;
  const run = (addresses: { address: string; family: number }[], all: boolean) =>
    new Promise<{ err: NodeJS.ErrnoException | null; address: unknown }>((resolve) =>
      publicLookup('example.com', { all }, (err, address) => resolve({ err, address }), resolver(addresses)));

  it('refuses a public name that resolves to a private address, even one of several', async () => {
    expect((await run([{ address: '192.168.1.5', family: 4 }], false)).err?.code).toBe('EPUBLICONLY');
    expect((await run([{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }], true)).err?.code).toBe('EPUBLICONLY');
  });
  it('answers in the shape the caller asked for', async () => {
    expect(await run([{ address: '8.8.8.8', family: 4 }], false)).toEqual({ err: null, address: '8.8.8.8' });
    expect((await run([{ address: '8.8.8.8', family: 4 }], true)).address).toEqual([{ address: '8.8.8.8', family: 4 }]);
  });
});

describe('guardedFetch', () => {
  it('never connects to this machine, whatever the URL says', async () => {
    let hits = 0;
    const server = createServer((_req, res) => { hits++; res.end('secret'); });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      await expect(guardedFetch(`http://localhost:${port}/`)).rejects.toThrow();
      expect(hits).toBe(0);
    } finally {
      server.close();
    }
  });
});

describe('publicFetch and makeFetcher', () => {
  const fake = (routes: Record<string, () => Response>) => {
    const asked: { url: string; method?: string }[] = [];
    const impl = (async (url: string, init?: RequestInit) => {
      asked.push({ url, method: init?.method });
      return routes[url]?.() ?? new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    return { asked, impl };
  };

  it('refuses a redirect to a private host before requesting it', async () => {
    const { asked, impl } = fake({ 'https://feed.example.com/': () => new Response(null, { status: 302, headers: { location: 'http://10.0.0.1/' } }) });
    await expect(publicFetch('https://feed.example.com/', { maxBytes: 100 }, impl)).rejects.toThrow(/Refused/);
    expect(asked.map((a) => a.url)).toEqual(['https://feed.example.com/']);
  });

  it('turns a POST into a GET on 303', async () => {
    const { asked, impl } = fake({
      'https://a.example.com/': () => new Response(null, { status: 303, headers: { location: '/b' } }),
      'https://a.example.com/b': () => new Response('ok'),
    });
    const res = await publicFetch('https://a.example.com/', { method: 'POST', body: '{}', maxBytes: 100 }, impl);
    expect(res.ok).toBe(true);
    expect(asked[1]).toEqual({ url: 'https://a.example.com/b', method: 'GET' });
  });

  it('makeFetcher fails on an oversized feed instead of buffering it', async () => {
    const huge = () => new Response('x', { headers: { 'content-length': String(64 * 1024 * 1024) } });
    const get = makeFetcher('test', 1000, fake({ 'https://big.example.com/': huge }).impl);
    await expect(get('https://big.example.com/')).rejects.toThrow(/over/);
  });

  it('makeFetcher throws on an error status and returns text otherwise', async () => {
    const { impl } = fake({ 'https://ok.example.com/': () => new Response('hello') });
    const get = makeFetcher('test', 1000, impl);
    expect(await get('https://ok.example.com/')).toBe('hello');
    await expect(get('https://ok.example.com/missing')).rejects.toThrow(/HTTP 404/);
  });

  it('makeFetcher keeps a cookie jar between calls and sends extra headers', async () => {
    const seen: Record<string, string>[] = [];
    const impl = (async (_url: string, init?: RequestInit) => {
      seen.push({ ...(init?.headers as Record<string, string>) });
      const res = new Response('{}');
      res.headers.append('set-cookie', 'sid=abc; Path=/; HttpOnly');
      res.headers.append('set-cookie', 'csrf=x%7Cy; Secure');
      return res;
    }) as unknown as typeof fetch;
    const get = makeFetcher('test', 1000, impl);
    const jar = new Map<string, string>();
    await get('https://d.example.com/a', { jar });
    await get('https://d.example.com/b', { jar, headers: { 'x-csrf-token': 't' } });
    expect(seen[0].cookie).toBeUndefined();
    expect(seen[1].cookie).toBe('sid=abc; csrf=x%7Cy');
    expect(seen[1]['x-csrf-token']).toBe('t');
    expect(seen[1]['content-type']).toBeUndefined();
  });
});
