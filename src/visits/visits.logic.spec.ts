import { countryCode, isBot, maltaDay, referrerHost, visitorHash, visitPath, visitSource } from './visits.logic.js';

const CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('isBot', () => {
  it('lets real browsers through and stops crawlers, previews and scripts', () => {
    expect(isBot(CHROME)).toBe(false);
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(isBot('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36')).toBe(true);
    expect(isBot('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)')).toBe(true);
    expect(isBot('curl/8.7.1')).toBe(true);
    expect(isBot(undefined)).toBe(true);
  });
});

describe('maltaDay', () => {
  it('uses the Malta calendar day, not UTC', () => {
    expect(maltaDay(new Date('2026-11-19T22:59:00Z'))).toBe('2026-11-19');
    expect(maltaDay(new Date('2026-11-19T23:01:00Z'))).toBe('2026-11-20');
    expect(maltaDay(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
    expect(maltaDay(new Date('2026-07-01T22:01:00Z'))).toBe('2026-07-02');
  });
});

describe('visitorHash', () => {
  it('is stable within a salt and changes with salt, IP or browser', () => {
    const h = visitorHash('salt', '1.2.3.4', CHROME);
    expect(h).toHaveLength(32);
    expect(visitorHash('salt', '1.2.3.4', CHROME)).toBe(h);
    expect(visitorHash('other', '1.2.3.4', CHROME)).not.toBe(h);
    expect(visitorHash('salt', '1.2.3.5', CHROME)).not.toBe(h);
    expect(visitorHash('salt', '1.2.3.4', `${CHROME} x`)).not.toBe(h);
    expect(h).not.toContain('1.2.3.4');
  });
});

describe('referrerHost', () => {
  it('keeps only another site’s host', () => {
    expect(referrerHost('https://www.google.com/search?q=igaming+jobs', 'firstlookroles.com')).toBe('google.com');
    expect(referrerHost('https://www.linkedin.com/feed/', 'firstlookroles.com')).toBe('linkedin.com');
    expect(referrerHost('https://firstlookroles.com/about', 'firstlookroles.com')).toBe('');
    expect(referrerHost('https://www.firstlookroles.com/', 'firstlookroles.com')).toBe('');
    expect(referrerHost('http://localhost:3000/', 'localhost:3000')).toBe('');
    expect(referrerHost('', 'firstlookroles.com')).toBe('');
    expect(referrerHost('javascript:alert(1)', 'firstlookroles.com')).toBe('');
    expect(referrerHost('android-app://com.slack/', 'firstlookroles.com')).toBe('');
  });
});

describe('visitSource', () => {
  it('prefers a sane utm_source over the referrer', () => {
    expect(visitSource('', 'chatgpt.com', 'firstlookroles.com')).toBe('chatgpt.com');
    expect(visitSource('https://chatgpt.com/', 'ChatGPT.com ', 'firstlookroles.com')).toBe('chatgpt.com');
    expect(visitSource('', 'www.perplexity.ai', 'firstlookroles.com')).toBe('perplexity.ai');
  });
  it('falls back to the referrer host when utm_source is missing or junk', () => {
    expect(visitSource('https://www.google.com/search', '', 'firstlookroles.com')).toBe('google.com');
    expect(visitSource('https://www.google.com/search', '<script>', 'firstlookroles.com')).toBe('google.com');
    expect(visitSource('', 'x'.repeat(61), 'firstlookroles.com')).toBe('');
    expect(visitSource('', '', 'firstlookroles.com')).toBe('');
  });
});

describe('countryCode', () => {
  it('accepts two-letter codes and drops unknown and Tor', () => {
    expect(countryCode('mt')).toBe('MT');
    expect(countryCode('XX')).toBe('');
    expect(countryCode('T1')).toBe('');
    expect(countryCode('Malta')).toBe('');
    expect(countryCode(undefined)).toBe('');
  });
});

describe('visitPath', () => {
  it('keeps same-site paths and falls back to the home page', () => {
    expect(visitPath('/jobs/acme-dev-1a2b3c4d')).toBe('/jobs/acme-dev-1a2b3c4d');
    expect(visitPath('https://evil.example/')).toBe('/');
    expect(visitPath('')).toBe('/');
  });
});
