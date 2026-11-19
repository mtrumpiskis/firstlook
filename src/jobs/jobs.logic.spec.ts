import { likeLiteral } from './jobs.service.js';
import { dateKind, displayStatus, historyEntry, jobAge, httpUrl, linkedinState, list, maltaMidnight, MIX_COMPANY_STEP_HOURS, MIX_JITTER_HOURS, mixedOrderParams, mixSeed } from './jobs.logic.js';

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

describe('job age', () => {
  const now = new Date('2026-11-19T12:00:00Z');
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

  it('flags roles first posted 90+ days and a year+ ago', () => {
    expect(jobAge(daysAgo(89), now)).toBe('recent');
    expect(jobAge(daysAgo(90), now)).toBe('old');
    expect(jobAge(daysAgo(364), now)).toBe('old');
    expect(jobAge(daysAgo(365), now)).toBe('very-old');
  });

  it('prints "first seen" only when firstSeenAt is our own sighting', () => {
    // Created while we watched: firstSeenAt is when we saw it.
    expect(dateKind(daysAgo(2), null, daysAgo(2))).toBe('seen');
    // Backfill dated from the employer's posting date: not our sighting.
    expect(dateKind(daysAgo(400), daysAgo(400), daysAgo(400))).toBe('posted');
    // Backfill with no employer date: we did first see it then.
    expect(dateKind(daysAgo(30), null, daysAgo(30))).toBe('seen');
    // Repost of a role listed months earlier.
    expect(dateKind(daysAgo(1), null, daysAgo(200))).toBe('posted');
    // New job whose employer date is older than our sighting.
    expect(dateKind(daysAgo(1), daysAgo(120), daysAgo(120))).toBe('posted');
  });
});

describe('mixed feed order', () => {
  it('seeds by UTC hour so pages stay consistent within the hour', () => {
    expect(mixSeed(new Date('2026-11-19T10:05:00Z'))).toBe(mixSeed(new Date('2026-11-19T10:59:59Z')));
    expect(mixSeed(new Date('2026-11-19T10:59:59Z'))).not.toBe(mixSeed(new Date('2026-11-19T11:00:00Z')));
  });
  it('passes the step and jitter in seconds', () => {
    expect(mixedOrderParams(new Date('2026-11-19T10:00:00Z'))).toMatchObject({ mixStep: MIX_COMPANY_STEP_HOURS * 3600, mixJitter: MIX_JITTER_HOURS * 3600 });
  });
});
