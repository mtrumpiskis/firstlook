import { clientKey } from './throttle.js';

describe('clientKey', () => {
  it("prefers Cloudflare's visitor address, then the socket's", () => {
    expect(clientKey({ headers: { 'cf-connecting-ip': '203.0.113.9' }, ip: '172.18.0.5' })).toBe('203.0.113.9');
    expect(clientKey({ headers: {}, ip: '192.168.1.20' })).toBe('192.168.1.20');
    expect(clientKey({})).toBe('unknown');
  });
});
