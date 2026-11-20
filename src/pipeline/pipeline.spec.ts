import { classifyFamily, classifyLevel, isGenericPosting } from './classify.js';
import type { RawJob } from '../collect/types.js';
import { diffJobs, isCollectable, mergeDuplicates, openSinceFor, removalsLookSafe, type HeldJob } from './diff.js';
import { fingerprint, firstPlace, groupDuplicates, isShownRegion, joinLocations, regionFor, regionForCountry, shownSql } from './location.js';

describe('classifyFamily', () => {
  it.each([
    ['Head of Payments Operations', 'Payments'],
    ['Payments Integration Engineer', 'Payments'],
    ['Fraud Analyst', 'Payments'],
    ['MLRO', 'Compliance'],
    ['AML Analyst', 'Compliance'],
    ['CRM Manager, Casino', 'CRM'],
    ['VIP Account Manager', 'CRM'],
    ['Odds Compiler', 'Trading'],
    ['Senior Trader, Sportsbook', 'Trading'],
    ['Affiliate Manager', 'Marketing'],
    ['Customer Support Agent (German)', 'Customer support'],
    ['Financial Controller', 'Finance'],
    ['Accountant', 'Finance'],
    ['Backend Engineer (Go)', 'Tech'],
    ['Support Engineer', 'Tech'],
    ['Product Owner', 'Product'],
    ['Talent Acquisition Partner', 'People'],
    ['Korean Speaking Game Presenter', 'Live casino'],
    ['Shuffler', 'Live casino'],
    ['Shopmitarbeiter in Teilzeit - gerne Quereinsteiger (m/w/d)', 'Retail'],
    ['Business Development Manager, Monetization', 'Sales'],
    ['Senior Casino Account Manager', 'Sales'],
    ['Senior 2D Artist', 'Product'],
    ['Project Manager - PMO', 'Operations'],
    ['Head of Operations Live Casino', 'Live casino'],
    ['Stadia - Bar & Catering Team Member', 'Retail'],
    ['Pastry Cook', 'Other'],
  ])('%s -> %s', (title, family) => {
    expect(classifyFamily(title)).toBe(family);
  });

  it('falls back to the department only when the title says nothing', () => {
    expect(classifyFamily('Specialist', 'Payments')).toBe('Payments');
    expect(classifyFamily('Backend Engineer', 'Marketing')).toBe('Tech');
  });
});

describe('classifyLevel', () => {
  it.each([
    ['Head of CRM', 'Lead'],
    ['Engineering Director', 'Lead'],
    ['Senior Trader', 'Senior'],
    ['Sr. Data Engineer', 'Senior'],
    ['Junior Accountant', 'Junior'],
    ['Graduate Analyst', 'Junior'],
    ['CRM Manager', 'Mid'],
  ])('%s -> %s', (title, level) => {
    expect(classifyLevel(title)).toBe(level);
  });
});

describe('regionFor', () => {
  it.each([
    ["St Julian's", false, 'Malta'],
    ['Gżira', false, 'Malta'],
    ['Sliema, Malta / London, UK', false, 'Malta'],
    ['London, UK / Sliema, Malta', false, 'UK'],
    ['Limassol', false, 'Cyprus'],
    ['Douglas, Isle of Man', false, 'Isle of Man'],
    ['St Helier, Jersey', false, 'Jersey'],
    ['Jersey City, New Jersey', false, 'North America'],
    ['St Peter Port, Guernsey', false, 'Guernsey'],
    ['Sofia', false, 'Bulgaria'],
    ['Toscana', false, 'Italy'],
    ['Reggio Emilia Kennedy', false, 'Italy'],
    ['Wincity Firenze', false, 'Italy'],
    ['Praha 2, Czechia', false, 'Czechia'],
    ['Remote EU', false, 'Remote'],
    ['', true, 'Remote'],
    ['Lima', false, 'Latin America'],
    ['Paddington Office', false, 'Other'],
    ['Malmö', false, 'Sweden'],
    ['Bogotá', false, 'Latin America'],
    ['Tal-Pietà, Pieta', false, 'Malta'],
    ["T'bilisi, Georgia", false, 'Georgia'],
    ['Wien, Austria', false, 'Austria'],
    ['Bordeaux, France', false, 'France'],
    ['Strabane, Northern Ireland, United Kingdom', false, 'UK'],
    ['Dublin, IE', false, 'Ireland'],
    ['Melbourne, Victoria, Australia, Sydney, New South Wales, Australia', false, 'Asia-Pacific'],
    ['Boston, MA', false, 'North America'],
    ['Lansing, MI, US', false, 'North America'],
    ['Remote - US', true, 'North America'],
    ['Atlanta, GA preferred, Remote', true, 'North America'],
    ['Noida, UP, IN', false, 'Asia-Pacific'],
    ['Remote - European Region', true, 'Remote'],
    ['Berlin, BE, Germany', false, 'Germany'],
    ['Madrid, MD, Spain', false, 'Spain'],
    // The first European place wins, even after a non-European one.
    ['Tel Aviv-Yafo, Israel / Amsterdam, Netherlands / London, United Kingdom', false, 'Netherlands'],
    ['San Francisco, CA - Remote / United Kingdom - Remote', true, 'UK'],
    // "us" as an ordinary word is not the United States.
    ['Join us in Sliema', false, 'Malta'],
  ])('%s -> %s', (location, remote, region) => {
    expect(regionFor(location, remote)).toBe(region);
  });

  it('maps a visitor country to a European region only', () => {
    expect(regionForCountry('MT')).toBe('Malta');
    expect(regionForCountry('gb')).toBe('UK');
    expect(regionForCountry('US')).toBeNull();
    expect(regionForCountry(undefined)).toBeNull();
  });

  it('shows Europe, Remote and Other; hides the rest', () => {
    expect(['Malta', 'Remote', 'Other', 'France'].every(isShownRegion)).toBe(true);
    expect(['North America', 'Latin America', 'Asia-Pacific', 'Africa', 'Middle East'].some(isShownRegion)).toBe(false);
    expect(shownSql()).toContain("j.region NOT IN ('North America'");
  });

  it('hides stale open jobs and folded postings, unless asked to keep folded ones', () => {
    expect(shownSql()).toContain("j.removedAt IS NOT NULL OR j.lastSeenAt > now() - interval '7 days'");
    expect(shownSql()).toContain('j.groupedInto IS NULL');
    expect(shownSql('j', { grouped: true })).not.toContain('groupedInto');
  });

  it('fingerprints ignore case, accents and bracketed suffixes', () => {
    expect(fingerprint('c1', 'Customer Support Agent (German)', 'Malta')).toBe(fingerprint('c1', 'customer support  agent', 'Malta'));
  });
});

describe('diffJobs', () => {
  const f = (title: string, extra: Partial<HeldJob['fields']> = {}) => ({ title, location: 'Malta', region: 'Malta', remote: false, department: '', level: 'Mid', ...extra });
  const held: HeldJob[] = [
    { id: '1', externalId: 'a', fields: f('Accountant'), removedAt: null },
    { id: '2', externalId: 'b', fields: f('Trader'), removedAt: null },
    { id: '3', externalId: 'c', fields: f('MLRO'), removedAt: new Date('2026-11-01') },
    { id: '4', externalId: 'd', fields: f('QA'), removedAt: null },
  ];

  it('finds created, changed, reopened, unchanged and removed jobs', () => {
    const d = diffJobs(held, [
      { externalId: 'a', fields: f('Accountant') },
      { externalId: 'b', fields: f('Senior Trader', { level: 'Senior' }) },
      { externalId: 'c', fields: f('MLRO') },
      { externalId: 'e', fields: f('New role') },
      { externalId: 'e', fields: f('New role') },
    ], { allowRemovals: true });
    expect(d.unchanged).toEqual(['1']);
    expect(d.changed).toEqual([{ id: '2', fields: f('Senior Trader', { level: 'Senior' }), changes: { title: ['Trader', 'Senior Trader'], level: ['Mid', 'Senior'] } }]);
    expect(d.reopened.map((r) => r.id)).toEqual(['3']);
    expect(d.created.map((c) => c.externalId)).toEqual(['e']);
    expect(d.removed).toEqual(['4']);
  });

  it('a new office text in the same region is a silent update, a new region is a change', () => {
    const one: HeldJob[] = [{ id: '1', externalId: 'a', fields: f('Analyst', { location: 'Nicosia, Cyprus', region: 'Cyprus' }), removedAt: null }];
    const same = diffJobs(one, [{ externalId: 'a', fields: f('Analyst', { location: 'Limassol, Cyprus', region: 'Cyprus' }) }], { allowRemovals: true });
    expect(same.silent.map((x) => x.id)).toEqual(['1']);
    expect(same.changed).toEqual([]);
    const moved = diffJobs(one, [{ externalId: 'a', fields: f('Analyst', { location: 'Sliema', region: 'Malta' }) }], { allowRemovals: true });
    expect(moved.changed[0].changes).toEqual({ region: ['Cyprus', 'Malta'] });
  });

  it('merges a job listed once per office into one job', () => {
    const base = { externalId: 'X', title: 'Analyst', remote: false, department: '', url: 'u', postedAt: null };
    const merged = mergeDuplicates([{ ...base, location: 'Limassol, Cyprus' }, { ...base, location: 'Sofia, Bulgaria' }, { ...base, location: 'Limassol, Cyprus' }]);
    expect(merged).toEqual([{ ...base, location: 'Limassol, Cyprus / Sofia, Bulgaria' }]);
  });

  it('removes nothing when removals are not allowed', () => {
    expect(diffJobs(held, [], { allowRemovals: false }).removed).toEqual([]);
  });

  it('treats a sudden collapse of a board as broken, not empty', () => {
    expect(removalsLookSafe(3, 0)).toBe(true);
    expect(removalsLookSafe(50, 0)).toBe(false);
    expect(removalsLookSafe(50, 9)).toBe(false);
    expect(removalsLookSafe(50, 10)).toBe(true);
  });
});

describe('isGenericPosting', () => {
  it.each([
    'Future Opportunities',
    'Talent Pool–Future Opportunities',
    'Open Application - Malta F/M',
    'General Applications',
    'General Application for Game Presenter & Shuffler Roles - Malta Studios',
    'Join our Talent Pool – Software Engineering',
    'Join our Talent Community!',
    'General Interest - Join Our Team',
    'JOIN THE PROPHETX TALENT NETWORK',
    'Sales / Commercial / Customer Success - Talent Pool',
    'Expression of Interest',
    'Express your interest speculatively',
    'Register With Us',
    'Send Us Your Resume!',
    'Join Us 2026',
    'Open candidacy',
    'Spontaneous Application',
    'Initiativbewerbung (m/w/d)',
    'Candidature spontanée',
    "Don\u2019t see the right role?",
    "Can't find a job that suits you?",
    'Open Day: Risk | Fraud | AML | Responsible Gambling | Financial Crime Opportunities',
  ])('hides %s', (title) => {
    expect(isGenericPosting(title)).toBe(true);
  });

  it.each([
    'HR Generalist',
    'Assistant General Counsel – Interactive',
    'General Assistant',
    'Senior Application Security Engineer',
    'Database Administrator',
    'Finance Applications Specialist',
    'Early Career Opportunities: Technology & Product',
    'Technical Sourcer (Seasonal-to-Perm Opportunity) - Engineering',
    'Talent Acquisition Partner',
    'Cashier? Earn Up to $23/hr (Tips) On Camera – No Register, No Lines – Atlantic City',
    'Product Director - Mobile Application F/M',
  ])('keeps %s', (title) => {
    expect(isGenericPosting(title)).toBe(false);
  });
});

describe('isCollectable', () => {
  const raw = (over: Partial<RawJob> = {}): RawJob => ({ externalId: '1', title: 'CRM Manager', location: 'Malta', remote: false, department: '', url: 'https://jobs.example.com/1', postedAt: null, ...over });

  it('keeps a normal job', () => {
    expect(isCollectable(raw())).toBe(true);
  });

  it('drops items without an id or title, and talent pools', () => {
    expect(isCollectable(raw({ externalId: '' }))).toBe(false);
    expect(isCollectable(raw({ title: '' }))).toBe(false);
    expect(isCollectable(raw({ title: 'Open Application' }))).toBe(false);
  });

  it('drops items whose link is not a web page', () => {
    for (const url of ['', 'javascript:alert(1)', 'data:text/html,x', '/careers/1', undefined as unknown as string]) {
      expect(isCollectable(raw({ url }))).toBe(false);
    }
  });
});

describe('groupDuplicates', () => {
  const at = (d: string) => new Date(`2026-11-${d}T10:00:00Z`);
  const job = (id: string, title: string, firstSeen: string, more: Partial<{ companyId: string; region: string; department: string }> = {}) =>
    ({ id, companyId: 'c1', title, region: 'Malta', department: 'Support', firstSeenAt: at(firstSeen), ...more });

  it('folds the same role into the first one seen, then the lowest id', () => {
    const g = groupDuplicates([
      job('b', 'Danish speaking - Customer Service', '10'),
      job('c', 'Danish Speaking Customer Service', '12'),
      job('a', 'danish speaking customer service', '10'),
    ]);
    expect(Object.fromEntries(g)).toEqual({ a: null, b: 'a', c: 'a' });
  });

  it('keeps apart other languages, teams, regions and employers', () => {
    const g = groupDuplicates([
      job('a', 'Customer Support (German)', '10'),
      job('b', 'Customer Support (Italian)', '10'),
      job('c', 'Customer Support (German)', '11', { department: 'VIP' }),
      job('d', 'Customer Support (German)', '11', { region: 'Spain' }),
      job('e', 'Customer Support (German)', '11', { companyId: 'c2' }),
    ]);
    expect([...g.values()].every((v) => v === null)).toBe(true);
  });
});

describe('joinLocations', () => {
  it('names each place once, in order, splitting already-merged ones', () => {
    expect(joinLocations(['Odense, Denmark', 'Aarhus, Denmark / Odense, Denmark', 'aarhus, denmark', ''])).toBe('Odense, Denmark / Aarhus, Denmark');
  });

  it('counts the places past the third', () => {
    expect(joinLocations(['A', 'B', 'C', 'D', 'E'])).toBe('A / B / C +2 more');
    expect(firstPlace('A / B / C +2 more')).toBe('A');
    expect(firstPlace('A +2 more')).toBe('A');
    expect(firstPlace("St Julian's")).toBe("St Julian's");
  });
});

describe('openSinceFor', () => {
  const now = new Date('2026-11-19T12:00:00Z');

  it('is now for a brand-new job without an employer date', () => {
    expect(openSinceFor(now, null)).toEqual(now);
  });

  it('takes an earlier employer date but never a future or junk one', () => {
    expect(openSinceFor(now, new Date('2025-06-01T00:00:00Z'))).toEqual(new Date('2025-06-01T00:00:00Z'));
    expect(openSinceFor(now, new Date('2027-01-01T00:00:00Z'))).toEqual(now);
    expect(openSinceFor(now, new Date(0))).toEqual(now);
  });

  it('keeps the age of the role a repost replaces', () => {
    const original = new Date('2025-02-01T00:00:00Z');
    expect(openSinceFor(now, new Date('2026-11-18T00:00:00Z'), [new Date('2025-09-01T00:00:00Z'), original])).toEqual(original);
  });
});
