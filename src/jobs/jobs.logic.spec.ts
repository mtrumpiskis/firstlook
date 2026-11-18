import { likeLiteral } from './jobs.service.js';
import { displayStatus, historyEntry, httpUrl, linkedinState, list, maltaMidnight } from './jobs.logic.js';

describe('jobs logic', () => {
  const now = new Date('2026-11-18T10:00:00Z');

  it('shows the last event only while it is recent', () => {
    expect(displayStatus('created', new Date('2026-11-18T05:00:00Z'), now)).toBe('New');
    expect(displayStatus('reposted', new Date('2026-11-10T05:00:00Z'), now)).toBe('Reposted');
    expect(displayStatus('changed', new Date('2026-11-01T05:00:00Z'), now)).toBe('Open');
  });

  it('claims "not on LinkedIn" only after a check', () => {
    expect(linkedinState(null, null)).toBe('unknown');
    expect(linkedinState(now, null)).toBe('not_yet');
    expect(linkedinState(now, now)).toBe('seen');
  });

  it('finds Malta midnight in winter and summer time', () => {
    expect(maltaMidnight(new Date('2026-11-18T10:00:00Z')).toISOString()).toBe('2026-11-17T23:00:00.000Z');
    expect(maltaMidnight(new Date('2026-07-01T10:00:00Z')).toISOString()).toBe('2026-06-30T22:00:00.000Z');
    expect(maltaMidnight(new Date('2026-11-17T23:30:00Z')).toISOString()).toBe('2026-11-17T23:00:00.000Z');
  });

  it('splits list params', () => {
    expect(list('Malta, Cyprus,,')).toEqual(['Malta', 'Cyprus']);
    expect(list(undefined)).toEqual([]);
  });

  it('turns change events into readable lines', () => {
    const at = new Date('2026-11-18T09:00:00Z');
    expect(historyEntry('changed', at, { title: ['Dev', 'Senior Dev'], remote: [false, true], department: ['', 'Tech'] })).toEqual({
      at: '2026-11-18T09:00:00.000Z',
      type: 'changed',
      changes: ['Title: Dev → Senior Dev', 'Remote: no → yes', 'Department: (none) → Tech'],
    });
    expect(historyEntry('created', at, null).changes).toEqual([]);
    expect(historyEntry('changed', at, { junk: 'x' }).changes).toEqual([]);
  });
});

describe('likeLiteral', () => {
  it('escapes the LIKE wildcards and the escape character', () => {
    expect(likeLiteral('100% remote_first \\ ok')).toBe('100\\% remote\\_first \\\\ ok');
    expect(likeLiteral('CRM Manager')).toBe('CRM Manager');
  });
});

describe('httpUrl', () => {
  it('keeps web links and blanks everything else', () => {
    expect(httpUrl('https://jobs.example.com/1')).toBe('https://jobs.example.com/1');
    expect(httpUrl('HTTP://x.example.com')).toBe('HTTP://x.example.com');
    for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', '//evil.example.com', '', null, undefined]) expect(httpUrl(bad)).toBe('');
  });
});
