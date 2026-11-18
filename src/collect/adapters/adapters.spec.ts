import {
  ADAPTERS,
  parseAshby,
  parseGreenhouse,
  parseLever,
  parsePersonio,
  parseRecruitee,
  parseSmartRecruiters,
  parseTeamtailor,
  parseWorkable,
} from './index.js';

// Fixtures are trimmed copies of real responses (18 Nov 2026).

describe('place', () => {
  it('drops empty and repeated parts', async () => {
    const { place } = await import('../types.js');
    expect(place('Kyiv, , Ukraine')).toBe('Kyiv, Ukraine');
    expect(place('Tbilisi, Tbilisi, Georgia')).toBe('Tbilisi, Georgia');
    expect(place('Sliema, Malta /  / London, UK')).toBe('Sliema, Malta / London, UK');
  });
});

describe('feed parsers', () => {
  it('greenhouse', () => {
    const [j] = parseGreenhouse(JSON.stringify({ jobs: [{ id: 8161410, title: ' AI  Engineer ', absolute_url: 'https://job-boards.greenhouse.io/betsson/jobs/8161410', location: { name: 'Stockholm' }, first_published: '2026-08-27T07:59:41-04:00', updated_at: '2026-09-11T10:42:40-04:00' }] }), 'betsson');
    expect(j).toMatchObject({ externalId: '8161410', title: 'AI Engineer', location: 'Stockholm', remote: false, url: 'https://job-boards.greenhouse.io/betsson/jobs/8161410' });
    expect(j.postedAt?.toISOString()).toBe('2026-08-27T11:59:41.000Z');
  });

  it('ashby: hybrid with isRemote is not remote; unlisted jobs are skipped', () => {
    const jobs = parseAshby(JSON.stringify({ jobs: [
      { id: 'a1', title: 'Senior Martech & Automation Manager', department: 'Commercial', location: 'Sliema, Malta', isListed: true, isRemote: true, workplaceType: 'Hybrid', jobUrl: 'https://jobs.ashbyhq.com/x/a1', publishedAt: '2026-10-16T12:56:10.049+00:00' },
      { id: 'a2', title: 'Hidden', isListed: false, jobUrl: 'u' },
      { id: 'a3', title: 'Engineer', isRemote: true, workplaceType: 'Remote', jobUrl: 'u3' },
    ] }));
    expect(jobs.map((j) => j.externalId)).toEqual(['a1', 'a3']);
    expect(jobs[0]).toMatchObject({ location: 'Sliema, Malta', remote: false, department: 'Commercial' });
    expect(jobs[1].remote).toBe(true);
  });

  it('lever', () => {
    const [j] = parseLever(JSON.stringify([{ id: 'l1', text: 'Customer Success Manager', categories: { location: 'Atlanta, Georgia', department: 'Customer Success' }, workplaceType: 'hybrid', hostedUrl: 'https://jobs.lever.co/x/l1', createdAt: 1788199939703 }]));
    expect(j).toMatchObject({ externalId: 'l1', title: 'Customer Success Manager', department: 'Customer Success', remote: false });
    expect(parseLever('{"ok":false}')).toEqual([]);
  });

  it('smartrecruiters builds the public posting URL', () => {
    const [j] = parseSmartRecruiters(JSON.stringify({ totalFound: 1, content: [{ id: '744000162088529', name: ' Shopmitarbeiter (m/w/d) ', releasedDate: '2026-11-17T14:17:09.806Z', location: { city: 'Duisburg', country: 'de', remote: false, fullLocation: 'Duisburg, NRW, Germany' }, department: { label: 'TSANW Shops' } }] }), 'tipico');
    expect(j).toMatchObject({ title: 'Shopmitarbeiter (m/w/d)', location: 'Duisburg, NRW, Germany', url: 'https://jobs.smartrecruiters.com/tipico/744000162088529', department: 'TSANW Shops' });
  });

  it('smartrecruiters follows pagination until totalFound', async () => {
    const page = (n: number, offset: number) => JSON.stringify({ totalFound: 150, content: Array.from({ length: n }, (_, i) => ({ id: String(offset + i), name: `Job ${offset + i}`, location: {} })) });
    const urls: string[] = [];
    const result = await ADAPTERS.smartrecruiters.fetch('entain', async (url) => {
      urls.push(url);
      return url.includes('offset=0') ? page(100, 0) : page(50, 100);
    });
    expect(result.jobs).toHaveLength(150);
    expect(urls).toHaveLength(2);
  });

  it('recruitee parses its "UTC" timestamps', () => {
    const [j] = parseRecruitee(JSON.stringify({ offers: [{ id: 2822817, title: 'Junior Salesforce Support Specialist', location: 'Belgrade, Beograd, Serbia', remote: false, department: 'Finance', careers_url: 'https://bettercollective.recruitee.com/o/x', published_at: '2026-11-12 09:24:00 UTC' }] }));
    expect(j.postedAt?.toISOString()).toBe('2026-11-12T09:24:00.000Z');
    expect(j.department).toBe('Finance');
  });

  it('personio XML', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><workzag-jobs><position><id>2885178</id><office>Berlin</office><department>Go to Market</department><name>Business Development Representative (d/f/m)</name><createdAt>2026-11-11T17:43:42+00:00</createdAt></position></workzag-jobs>`;
    const [j] = parsePersonio(xml, 'acme');
    expect(j).toMatchObject({ externalId: '2885178', title: 'Business Development Representative (d/f/m)', location: 'Berlin', url: 'https://acme.jobs.personio.de/job/2885178' });
  });

  it('teamtailor RSS with several locations', () => {
    const rss = `<?xml version="1.0"?><rss xmlns:tt="https://teamtailor.com/locations"><channel><item><title>Payment Integration Manager</title><description>&lt;p&gt;x&lt;/p&gt;</description><pubDate>Tue, 17 Nov 2026 16:48:58 +0100</pubDate><link>https://softswiss.teamtailor.com/jobs/8757137-payment-integration-manager</link><remoteStatus>fully</remoteStatus><guid>0ec36a81</guid><tt:locations><tt:location><tt:name>Poznan, Poland</tt:name></tt:location><tt:location><tt:name>Belgrade, Serbia</tt:name></tt:location></tt:locations><tt:department>PSP</tt:department></item></channel></rss>`;
    const [j] = parseTeamtailor(rss);
    expect(j).toMatchObject({ externalId: '0ec36a81', title: 'Payment Integration Manager', location: 'Poznan, Poland / Belgrade, Serbia', remote: true, department: 'PSP' });
    expect(j.postedAt?.toISOString()).toBe('2026-11-17T15:48:58.000Z');
  });

  it('workable', () => {
    const [j] = parseWorkable(JSON.stringify({ jobs: [{ title: 'Risk Analyst', shortcode: 'ABC123', city: 'Sliema', country: 'Malta', telecommuting: false, department: 'Risk', url: 'https://apply.workable.com/j/ABC123', published_on: '2026-11-01' }] }), 'novibet');
    expect(j).toMatchObject({ externalId: 'ABC123', location: 'Sliema, Malta', remote: false });
  });

  it('workable: multi-office jobs get a stable, sorted location', () => {
    const job = (city: string) => ({ title: 'Analyst', shortcode: 'X', city, country: 'Cyprus', locations: [{ city: 'Sofia', country: 'Bulgaria' }, { city: 'Limassol', country: 'Cyprus' }, { city: 'Hidden', country: 'X', hidden: true }] });
    const a = parseWorkable(JSON.stringify({ jobs: [job('Limassol')] }), 'nuvei')[0];
    const b = parseWorkable(JSON.stringify({ jobs: [job('Sofia')] }), 'nuvei')[0];
    expect(a.location).toBe('Limassol, Cyprus / Sofia, Bulgaria');
    expect(b.location).toBe(a.location);
  });
});
