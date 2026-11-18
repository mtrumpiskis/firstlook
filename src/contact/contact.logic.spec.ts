import { contactSchema, isBot, pagePath } from './contact.logic.js';

describe('contactSchema', () => {
  it('accepts a normal message and fills defaults', () => {
    const r = contactSchema.parse({ email: 'a@b.co', message: '  Please add Acme Gaming.  ' });
    expect(r).toMatchObject({ name: '', topic: 'other', message: 'Please add Acme Gaming.', page: '', website: '' });
  });

  it('rejects a bad email, an unknown topic and a too-short message', () => {
    expect(contactSchema.safeParse({ email: 'nope', message: 'long enough text' }).success).toBe(false);
    expect(contactSchema.safeParse({ email: 'a@b.co', topic: 'spam', message: 'long enough text' }).success).toBe(false);
    expect(contactSchema.safeParse({ email: 'a@b.co', message: 'hi' }).success).toBe(false);
  });
});

describe('isBot', () => {
  it('flags only a filled honeypot', () => {
    expect(isBot({ website: '' })).toBe(false);
    expect(isBot({ website: '  ' })).toBe(false);
    expect(isBot({ website: 'http://spam.example' })).toBe(true);
  });
});

describe('pagePath', () => {
  it('keeps same-site paths and drops everything else', () => {
    expect(pagePath('/about')).toBe('/about');
    expect(pagePath('/jobs/acme-dev-1a2b3c4d?x=1#top')).toBe('/jobs/acme-dev-1a2b3c4d');
    expect(pagePath('https://evil.example/x')).toBe('');
    expect(pagePath('//evil.example')).toBe('');
    expect(pagePath('/<script>')).toBe('');
  });
});
