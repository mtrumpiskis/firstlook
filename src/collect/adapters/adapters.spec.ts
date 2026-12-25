import {
  ADAPTERS,
  parseRecruitis,
  parseRippling,
  parseTalentadore,
  parseFactorial,
  parsePrimeEntertainment,
  parseSuccessFactors,
  successFactorsTotal,
  parseAshby,
  parseBambooHr,
  parseBreezy,
  leverUrl,
  parsePinpoint,
  parseGreenhouse,
  parseHiBob,
  parseJobvite,
  parseComeet,
  cometBoard,
  parseDayforce,
  dayforceBoard,
  parseLever,
  parsePersonio,
  parseRecruitee,
  parseSmartRecruiters,
  parseTeamtailor,
  parseWorkable,
  parseWorkday,
  workdayBoard,
  teamtailorHost,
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
      { id: 'a1', title: 'Senior Martech & Automation Manager', department: 'Commercial', location: 'Sliema, Malta', isListed: true, isRemote: true, workplaceType: 'Hybrid', employmentType: 'FullTime', jobUrl: 'https://jobs.ashbyhq.com/x/a1', publishedAt: '2026-10-16T12:56:10.049+00:00' },
      { id: 'a2', title: 'Hidden', isListed: false, jobUrl: 'u' },
      { id: 'a3', title: 'Engineer', isRemote: true, workplaceType: 'Remote', jobUrl: 'u3' },
    ] }));
    expect(jobs.map((j) => j.externalId)).toEqual(['a1', 'a3']);
    expect(jobs[0]).toMatchObject({ location: 'Sliema, Malta', remote: false, department: 'Commercial', workplace: 'Hybrid', employment: 'FullTime' });
    expect(jobs[1].remote).toBe(true);
  });

  it('lever', () => {
    const [j] = parseLever(JSON.stringify([{ id: 'l1', text: 'Customer Success Manager', categories: { location: 'Atlanta, Georgia', department: 'Customer Success', commitment: 'Fixed-term contract' }, workplaceType: 'hybrid', hostedUrl: 'https://jobs.lever.co/x/l1', createdAt: 1788199939703 }]));
    expect(j).toMatchObject({ externalId: 'l1', title: 'Customer Success Manager', department: 'Customer Success', remote: false, workplace: 'hybrid', employment: 'Fixed-term contract' });
    expect(parseLever('{"ok":false}')).toEqual([]);
  });

  it('smartrecruiters builds the public posting URL', () => {
    const [j] = parseSmartRecruiters(JSON.stringify({ totalFound: 1, content: [{ id: '744000162088529', name: ' Shopmitarbeiter (m/w/d) ', releasedDate: '2026-11-17T14:17:09.806Z', location: { city: 'Duisburg', country: 'de', remote: false, hybrid: false, fullLocation: 'Duisburg, NRW, Germany' }, department: { label: 'TSANW Shops' }, typeOfEmployment: { label: 'Part-time' } }] }), 'tipico');
    expect(j).toMatchObject({ title: 'Shopmitarbeiter (m/w/d)', location: 'Duisburg, NRW, Germany', url: 'https://jobs.smartrecruiters.com/tipico/744000162088529', department: 'TSANW Shops', workplace: '', employment: 'Part-time' });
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
    const [j] = parseRecruitee(JSON.stringify({ offers: [{ id: 2822817, title: 'Junior Salesforce Support Specialist', location: 'Belgrade, Beograd, Serbia', remote: false, hybrid: true, on_site: false, employment_type_code: 'fulltime_permanent', department: 'Finance', careers_url: 'https://bettercollective.recruitee.com/o/x', published_at: '2026-11-12 09:24:00 UTC' }] }));
    expect(j.postedAt?.toISOString()).toBe('2026-11-12T09:24:00.000Z');
    expect(j).toMatchObject({ department: 'Finance', workplace: 'hybrid', employment: 'fulltime_permanent' });
  });

  it('personio XML', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><workzag-jobs><position><id>2885178</id><office>Berlin</office><department>Go to Market</department><name>Business Development Representative (d/f/m)</name><employmentType>permanent</employmentType><schedule>part-time</schedule><createdAt>2026-11-11T17:43:42+00:00</createdAt></position></workzag-jobs>`;
    const [j] = parsePersonio(xml, 'acme');
    expect(j).toMatchObject({ externalId: '2885178', title: 'Business Development Representative (d/f/m)', location: 'Berlin', url: 'https://acme.jobs.personio.de/job/2885178', employment: 'permanent part-time' });
  });

  it('teamtailor RSS with several locations', () => {
    const rss = `<?xml version="1.0"?><rss xmlns:tt="https://teamtailor.com/locations"><channel><item><title>Payment Integration Manager</title><description>&lt;p&gt;x&lt;/p&gt;</description><pubDate>Tue, 17 Nov 2026 16:48:58 +0100</pubDate><link>https://softswiss.teamtailor.com/jobs/8757137-payment-integration-manager</link><remoteStatus>fully</remoteStatus><guid>0ec36a81</guid><tt:locations><tt:location><tt:name>Poznan, Poland</tt:name></tt:location><tt:location><tt:name>Belgrade, Serbia</tt:name></tt:location></tt:locations><tt:department>PSP</tt:department></item></channel></rss>`;
    const [j] = parseTeamtailor(rss);
    expect(j).toMatchObject({ externalId: '0ec36a81', title: 'Payment Integration Manager', location: 'Poznan, Poland / Belgrade, Serbia', remote: true, department: 'PSP' });
    expect(j.postedAt?.toISOString()).toBe('2026-11-17T15:48:58.000Z');
  });

  it('reads the city and country when a Teamtailor office has no name', () => {
    const rss = '<rss xmlns:tt="https://teamtailor.com/locations"><channel><item><tt:locations><tt:location><tt:name/><tt:city>Tallinn</tt:city><tt:country>Estonia</tt:country></tt:location></tt:locations></item></channel></rss>';
    expect(parseTeamtailor(rss)[0].location).toBe('Tallinn, Estonia');
  });

  it('bamboohr', () => {
    const jobs = parseBambooHr(JSON.stringify({ meta: { totalCount: 2 }, result: [
      { id: '44', jobOpeningName: '2D Game Artist - Game Development', departmentLabel: 'Art', location: { city: 'Stockholm', state: 'Stockholm' }, atsLocation: { country: null, state: null, province: null, city: null }, isRemote: null, locationType: '0' },
      { id: '45', jobOpeningName: 'Remote Role', departmentLabel: null, location: {}, atsLocation: { city: 'Valletta', country: 'Malta' }, isRemote: null, locationType: '1' },
    ] }), 'hacksawstudios');
    expect(jobs[0]).toMatchObject({ externalId: '44', location: 'Stockholm', remote: false, department: 'Art', url: 'https://hacksawstudios.bamboohr.com/careers/44' });
    expect(jobs[1]).toMatchObject({ location: 'Valletta, Malta', remote: true, department: '' });
  });

  it('breezy: hybrid is not remote; several locations are joined', () => {
    const [j] = parseBreezy(JSON.stringify([{ id: 'e78310f01f5e01', name: 'AI-Augmented Data Engineer F/M', url: 'https://betclic-group.breezy.hr/p/e78310f01f5e01', type: { name: 'Temporary' }, published_date: '2026-09-11T13:49:58.246Z', department: 'Technology', location: { city: 'Bordeaux', country: { name: 'France' }, is_remote: true, remote_details: { value: 'hybrid' } }, locations: [{ city: 'Bordeaux', country: { name: 'France' } }, { city: 'Porto', country: { name: 'Portugal' } }] }]));
    expect(j).toMatchObject({ externalId: 'e78310f01f5e01', location: 'Bordeaux, France / Porto, Portugal', remote: false, department: 'Technology', workplace: 'hybrid', employment: 'Temporary' });
    expect(j.postedAt?.toISOString()).toBe('2026-09-11T13:49:58.246Z');
  });

  it('lever keys: US and EU cluster', () => {
    expect(leverUrl('winamax')).toBe('https://api.lever.co/v0/postings/winamax?mode=json');
    expect(leverUrl('eu:coinspaid')).toBe('https://api.eu.lever.co/v0/postings/coinspaid?mode=json');
  });

  it('pinpoint', () => {
    const [j] = parsePinpoint(JSON.stringify({ data: [{ id: '534586', title: 'Senior DevOps Engineer', url: 'https://gig.pinpointhq.com/en/postings/f6d46c10', workplace_type: 'hybrid', employment_type: 'full_time', job: { department: { name: 'Technology' } }, location: { city: 'St Julians', name: 'Malta' } }] }));
    expect(j).toMatchObject({ externalId: '534586', title: 'Senior DevOps Engineer', location: 'St Julians, Malta', remote: false, department: 'Technology', url: 'https://gig.pinpointhq.com/en/postings/f6d46c10', workplace: 'hybrid', employment: 'full_time' });
  });

  it('teamtailor keys: subdomain, region, custom domain', () => {
    expect(teamtailorHost('kambi')).toBe('kambi.teamtailor.com');
    expect(teamtailorHost('swishanalytics.na')).toBe('swishanalytics.na.teamtailor.com');
    expect(teamtailorHost('careers.relax-gaming.com')).toBe('careers.relax-gaming.com');
    expect(() => teamtailorHost('evil.com/x?')).toThrow();
  });

  it('workday: a real location, or the primary office from the path', () => {
    const jobs = parseWorkday(JSON.stringify({ total: 2, jobPostings: [
      { title: 'Customer Service Agent', externalPath: '/job/Manchester-NH-US/Customer-Service-Agent_R0022069', locationsText: 'Manchester, NH, US', postedOn: 'Posted Today', bulletFields: ['R0022069'] },
      { title: 'Commercial Manager', externalPath: '/job/SI---Ljubljana/Commercial-Manager_', locationsText: '3 Locations', postedOn: 'Posted 5 Days Ago' },
    ] }), 'bragggaming.wd107/External');
    expect(jobs[0]).toMatchObject({ externalId: '/job/Manchester-NH-US/Customer-Service-Agent_R0022069', location: 'Manchester, NH, US', postedAt: null, url: 'https://bragggaming.wd107.myworkdayjobs.com/en-US/External/job/Manchester-NH-US/Customer-Service-Agent_R0022069' });
    expect(jobs[1].location).toBe('SI - Ljubljana');
  });

  it('workday keys', () => {
    expect(workdayBoard('myhcm.wd3/Betway_Africa')).toEqual({ host: 'myhcm.wd3.myworkdayjobs.com', tenant: 'myhcm', site: 'Betway_Africa' });
    expect(() => workdayBoard('draftkings.wd1.myworkdayjobs.com/DraftKings')).toThrow();
  });

  it('workday pages with POST until a short page', async () => {
    const calls: { url: string; body: any }[] = [];
    const page = (n: number) => JSON.stringify({ total: 0, jobPostings: Array.from({ length: n }, (_, i) => ({ title: 'T', externalPath: `/job/X/T_${calls.length}-${i}`, locationsText: 'X' })) });
    const result = await ADAPTERS.workday.fetch('draftkings.wd1/DraftKings', async (url, init) => {
      calls.push({ url, body: JSON.parse(init!.body!) });
      return page(calls.length === 1 ? 20 : 3);
    });
    expect(calls.map((c) => c.body.offset)).toEqual([0, 20]);
    expect(calls[0].url).toBe('https://draftkings.wd1.myworkdayjobs.com/wday/cxs/draftkings/DraftKings/jobs');
    expect(result.jobs).toHaveLength(23);
  });

  it('workable goes through the proxy', () => {
    expect(ADAPTERS.workable.proxied).toBe(true);
    expect(ADAPTERS.greenhouse.proxied).toBeUndefined();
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

describe('parseHiBob', () => {
  const body = JSON.stringify({
    jobAdDetails: [
      { id: 'a1', title: 'Accounting  Specialist', department: 'Finance', site: 'Ireland - Dublin', country: 'Ireland', workspaceTypeId: 'hybrid', employmentType: 'Employee FTC', publishedAt: '2026-10-14T14:35:02.312541Z' },
      { id: 'b2', title: 'Engineer', department: 'Technology', site: 'Brazil - Sao Paulo', country: 'Brazil', workspaceTypeId: 'remote', publishedAt: null },
      { id: 'c3', title: 'Analyst', department: '', site: '', country: 'Bulgaria', workspaceTypeId: 'onsite' },
    ],
  });
  it('turns "Country - City" sites into "City, Country" and reads remote', () => {
    const jobs = parseHiBob(body, 'paysafe');
    expect(jobs.map((j) => j.location)).toEqual(['Dublin, Ireland', 'Sao Paulo, Brazil', 'Bulgaria']);
    expect(jobs.map((j) => j.remote)).toEqual([false, true, false]);
    expect(jobs.map((j) => j.workplace)).toEqual(['hybrid', 'remote', 'onsite']);
    expect(jobs[0].employment).toBe('Employee FTC');
    expect(jobs[0]).toMatchObject({ externalId: 'a1', title: 'Accounting Specialist', url: 'https://paysafe.careers.hibob.com/jobs/a1' });
    expect(jobs[0].postedAt?.toISOString()).toBe('2026-10-14T14:35:02.312Z');
  });
  it('sends the company in a header', async () => {
    const calls: unknown[][] = [];
    await ADAPTERS.hibob.fetch('paysafe', async (...args) => { calls.push(args); return body; });
    expect(calls[0]).toEqual(['https://paysafe.careers.hibob.com/api/job-ad', { headers: { companyidentifier: 'paysafe' } }]);
  });
});

describe('parseJobvite', () => {
  const html = `<table><tbody>
    <tr><td class="jv-job-list-name">
        <a href="/pragmaticplay/job/o0JUAfwX">Head of Lobby</a></td>
      <td class="jv-job-list-location">

            Sliema,
            Malta
      </td></tr>
    <tr><td class="jv-job-list-name"><a href="/pragmaticplay/job/og84AfwM">R&amp;D Lead (Remote)</a></td>
      <td class="jv-job-list-location">Sofia, Bulgaria</td></tr></tbody></table>`;
  it('reads the job table', () => {
    const jobs = parseJobvite(html, 'pragmaticplay');
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ externalId: 'o0JUAfwX', title: 'Head of Lobby', location: 'Sliema, Malta', url: 'https://jobs.jobvite.com/pragmaticplay/job/o0JUAfwX' });
    expect(jobs[1]).toMatchObject({ title: 'R&D Lead (Remote)', remote: false });
  });
  it('returns nothing for a page without jobs', () => {
    expect(parseJobvite('<html></html>', 'x')).toEqual([]);
  });
});

describe('parseComeet', () => {
  const body = JSON.stringify([
    { uid: 'E7.47E', name: 'Agile Delivery Manager', department: 'Technology', workplace_type: 'Hybrid', employment_type: 'Temp', url_active_page: 'https://jobs.888.com/888-position/?uid=E7.47E', location: { name: 'Israel', country: 'IL', city: 'Herzliya Pituach', is_remote: true } },
    { uid: 'E1.00A', name: 'Support Agent', department: 'CS', url_active_page: 'https://jobs.888.com/', url_comeet_hosted_page: 'https://www.comeet.com/jobs/E2.001/E1.00A', workplace_type: 'Remote', location: { name: 'Ceuta', country: 'ES', city: 'Ceuta', is_remote: false } },
  ]);
  it('maps positions and workplace type', () => {
    const jobs = parseComeet(body, 'E2.001/ABC123');
    expect(jobs[0]).toMatchObject({ externalId: 'E7.47E', location: 'Herzliya Pituach, Israel', remote: false, url: 'https://jobs.888.com/888-position/?uid=E7.47E', workplace: 'Hybrid', employment: 'Temp' });
    expect(jobs[1]).toMatchObject({ location: 'Ceuta, Spain', remote: true, url: 'https://www.comeet.com/jobs/E2.001/E1.00A' });
  });
  it('needs a "uid/token" key', () => {
    expect(() => cometBoard('E2.001')).toThrow();
    expect(cometBoard('E2.001/ABC123')).toEqual({ uid: 'E2.001', token: 'ABC123' });
  });
});

describe('dayforce', () => {
  const posting = (id: number, extra: object = {}) => ({
    jobPostingId: id, jobTitle: `Role  ${id}`, hasVirtualLocation: false, isEvergreen: false, postingStartTimestampUTC: '2026-06-03T00:00:00+00:00',
    postingLocations: [{ cityName: 'Cardiff', isoCountryCode: 'GB' }], ...extra,
  });
  it('maps postings, sorting and merging multi-site locations', () => {
    const body = JSON.stringify({ jobPostings: [
      posting(1),
      posting(2, { isEvergreen: true, postingLocations: [{ cityName: 'Leeds', isoCountryCode: 'GB' }, { cityName: 'Bath', isoCountryCode: 'GB' }, { cityName: 'Bath', isoCountryCode: 'GB' }] }),
    ] });
    const jobs = parseDayforce(body, 'rankgroup/CANDIDATEPORTAL');
    expect(jobs[0]).toMatchObject({ externalId: '1', title: 'Role 1', location: 'Cardiff, United Kingdom', url: 'https://jobs.dayforcehcm.com/en-GB/rankgroup/CANDIDATEPORTAL/jobs/1' });
    expect(jobs[0].postedAt?.toISOString()).toBe('2026-06-03T00:00:00.000Z');
    expect(jobs[1].location).toBe('Bath, United Kingdom / Leeds, United Kingdom');
    expect(jobs[1].postedAt).toBeNull();
  });
  it('gets a CSRF token, then pages with the same session until maxCount', async () => {
    const calls: { url: string; init?: any }[] = [];
    const result = await ADAPTERS.dayforce.fetch('rankgroup/CANDIDATEPORTAL', async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith('/api/auth/csrf')) { init!.jar!.set('sid', 'x'); return '{"csrfToken":"tok"}'; }
      const start = JSON.parse(init!.body!).paginationStart;
      const n = start === 0 ? 25 : 12;
      return JSON.stringify({ maxCount: 37, jobPostings: Array.from({ length: n }, (_, i) => posting(start + i)) });
    });
    expect(result.jobs).toHaveLength(37);
    expect(calls).toHaveLength(3);
    expect(calls[1].init.headers['x-csrf-token']).toBe('tok');
    expect(calls[1].init.jar).toBe(calls[0].init.jar);
    expect(JSON.parse(calls[2].init.body).paginationStart).toBe(25);
  });
  it('needs a "namespace/site" key', () => {
    expect(() => dayforceBoard('rankgroup')).toThrow();
  });
});

describe('parseSuccessFactors', () => {
  // Trimmed from jobs.igt.com (table layout: rows, each title link twice, a date).
  const table = `<span class="paginationLabel">Results <b>1 – 2</b> of <b>119</b></span>
    <tbody>
      <tr class="data-row">
        <td class="colTitle"><span class="jobTitle hidden-phone">
          <a href="/IGT/job/Warsaw-Senior-QA-Engineer/1370011257/" class="jobTitle-link">Senior QA Engineer</a></span>
          <div class="jobdetail-phone visible-phone"><span class="jobTitle visible-phone">
            <a class="jobTitle-link" href="/IGT/job/Warsaw-Senior-QA-Engineer/1370011257/">Senior QA Engineer</a></span>
            <span class="jobLocation visible-phone">
              <span class="jobLocation">
                Warsaw, PL, 00-807
              </span></span>
            <span class="jobDate visible-phone">Nov 19, 2026
            </span></div></td>
        <td class="colLocation hidden-phone"><span class="jobLocation">Warsaw, PL, 00-807</span></td>
        <td class="colDate hidden-phone"><span class="jobDate">Nov 19, 2026
          </span></td>
      </tr>
      <tr class="data-row">
        <td class="colTitle"><span class="jobTitle hidden-phone">
          <a href="/IGT/job/IA-Statewide-Field-Technician/1362312657/" class="jobTitle-link">Field Technician &amp; Installer</a></span></td>
        <td class="colLocation hidden-phone"><span class="jobLocation">IA Statewide, IA, US +1 more&hellip;</span></td>
      </tr>
    </tbody>`;
  // Trimmed from jobs.feg.eu (tile layout: no date, location in its own field).
  const tiles = `<span id="tile-search-results-label">Showing 1 to 25 of 36 Jobs</span>
    <ul id="job-tile-list">
    <li class="job-tile job-id-1369200001" data-url="/job/London-Trading-Analyst-EC2A-3B/1369200001/">
      <a class="jobTitle-link fontcolor8f19" data-focus-tile=".job-id-1369200001" href="/job/London-Trading-Analyst-EC2A-3B/1369200001/">
        Trading Analyst
      </a>
      <div id="job-1369200001-desktop-section-location-value">London, GB, EC2A 3B
      </div>
    </li>
    <li class="job-tile job-id-968583255" data-url="/job/Praha-2-Data-Engineer-120-00/968583255/">
      <a class="jobTitle-link" href="/job/Praha-2-Data-Engineer-120-00/968583255/">Data Engineer</a>
      <div id="job-968583255-desktop-section-location-value">Praha 2, CZ, 120 00</div>
    </li></ul>`;

  it('reads the table layout once per row, with dates and named countries', () => {
    const jobs = parseSuccessFactors(table, 'jobs.igt.com');
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ externalId: '1370011257', title: 'Senior QA Engineer', location: 'Warsaw, Poland', url: 'https://jobs.igt.com/IGT/job/Warsaw-Senior-QA-Engineer/1370011257/' });
    expect(jobs[0].postedAt?.toISOString()).toBe('2026-11-19T12:00:00.000Z');
    expect(jobs[1]).toMatchObject({ title: 'Field Technician & Installer', location: 'IA Statewide, IA, United States', postedAt: null });
  });

  it('reads the tile layout, dropping postcodes', () => {
    const jobs = parseSuccessFactors(tiles, 'jobs.feg.eu');
    expect(jobs.map((j) => [j.externalId, j.title, j.location])).toEqual([
      ['1369200001', 'Trading Analyst', 'London, United Kingdom'],
      ['968583255', 'Data Engineer', 'Praha 2, Czechia'],
    ]);
  });

  it('finds the total in either layout', () => {
    expect(successFactorsTotal(table)).toBe(119);
    expect(successFactorsTotal(tiles)).toBe(36);
    expect(successFactorsTotal('<html></html>')).toBe(0);
  });

  it('pages by what each page returned, and refuses a key that is not a host', async () => {
    const pages = [tiles, '<ul></ul>'];
    const urls: string[] = [];
    const result = await ADAPTERS.successfactors.fetch('jobs.feg.eu', async (url) => { urls.push(url); return pages.shift() ?? ''; });
    expect(urls).toEqual(['https://jobs.feg.eu/search/?q=&startrow=0', 'https://jobs.feg.eu/search/?q=&startrow=2']);
    expect(result.jobs).toHaveLength(2);
    await expect(ADAPTERS.successfactors.fetch('jobs.feg.eu/../x', async () => '')).rejects.toThrow('Bad SuccessFactors key');
  });
});

describe('parseRecruitis', () => {
  // Trimmed from allwyn.jobs.recruitis.io/api/jobs.
  const body = JSON.stringify({ data: [
    { id: 501583, title: 'Global Partnerships Coordinator', company: 'Allwyn', location: 'Praha', postedAt: '2026-11-18T13:24:40+01:00', shortDesc: '<p>…</p>' },
    { id: 501306, title: 'Group Data Architect', company: 'Allwyn', location: 'Prague, London, Luzern, Vienna, Atény', postedAt: '2026-11-10T09:00:00+01:00' },
  ], meta: { entries_total: 2 } });
  it('reads jobs, one place per listed city, with a working link', () => {
    const jobs = parseRecruitis(body, 'allwyn');
    expect(jobs[0]).toMatchObject({ externalId: '501583', title: 'Global Partnerships Coordinator', location: 'Praha', url: 'https://jobs.recruitis.io/allwyn/501583-global-partnerships-coordinator' });
    expect(jobs[0].postedAt?.toISOString()).toBe('2026-11-18T12:24:40.000Z');
    expect(jobs[1].location).toBe('Prague / London / Luzern / Vienna / Atény');
  });
});

describe('parseRippling', () => {
  // Trimmed from ats.rippling.com/api/v2/board/whitehatgaming/jobs.
  const body = JSON.stringify({ items: [
    { id: 'b0ff08a5-82c8-4211-88df-87c2b6759afd', name: 'Product Owner - Payments & Risk', url: 'https://ats.rippling.com/whitehatgaming/jobs/b0ff08a5-82c8-4211-88df-87c2b6759afd', department: { name: 'Product' }, locations: [{ name: 'Remote', country: 'Spain', countryCode: 'ES', city: null, workplaceType: 'REMOTE' }] },
    { id: 'c1', name: 'CRM Executive', url: 'https://ats.rippling.com/whitehatgaming/jobs/c1', department: { name: 'Marketing' }, locations: [{ name: 'Sliema', country: 'Malta', city: 'Sliema', workplaceType: 'ON_SITE' }] },
  ], page: 0, totalItems: 2, totalPages: 1 });
  it('reads jobs with their places and remote flag', () => {
    const jobs = parseRippling(body);
    expect(jobs[0]).toMatchObject({ externalId: 'b0ff08a5-82c8-4211-88df-87c2b6759afd', location: 'Spain', remote: true, department: 'Product', postedAt: null });
    expect(jobs[1]).toMatchObject({ location: 'Sliema, Malta', remote: false });
  });
});

describe('parseTalentadore', () => {
  // Trimmed from ats.talentadore.com/positions/rR1TqSR/json?v=2.
  const body = JSON.stringify({ version: 2, jobs: [
    { id: 'MlMNV', name: '2D Game Artist', link: 'https://ats.talentadore.com/apply/2d-game-artist/Ab12', business_unit_name: 'ELK Studios AB', updated: '2026-10-01T08:00:00Z', start_date: '2026-11-19T17:35:13Z', city: 'Stockholm', country: 'Sweden', description_html: '<p>Draw</p>' },
  ] });
  it('dates jobs from "updated", not the request-time start date', () => {
    const [job] = parseTalentadore(body);
    expect(job).toMatchObject({ externalId: 'MlMNV', title: '2D Game Artist', location: 'Stockholm, Sweden', department: 'ELK Studios AB' });
    expect(job.postedAt?.toISOString()).toBe('2026-10-01T08:00:00.000Z');
  });
});

describe('parseFactorial', () => {
  // Trimmed from kwiff.factorial.com.
  const html = `<div data-target='job-filters.officeGroup'>
<div class='mb-12'><div class='mb-2 sm:mb-4'><h3 class="text-xl sm:text-xl2 font-bold">London
</h3></div>
<ul class='w-full text-left'>
<li class='job-offer-item w-full' data-is-remote='false' data-job-postings-url='https://kwiff.factorial.com/job_posting/backend-engineer-318383' data-location-key='city:london'>
<span class='md:w-3/6'><div class="text-sm sm:text-base leading-xs font-bold text-gray-500 text-left">Backend Engineer
</div></span>
<div class='flex-grow md:w-1/6'><div class="text-sm leading-sm font-normal text-gray-350 text-left">Engineering
</div></div>
<div class='flex-grow md:w-1/6'><div class="text-sm leading-sm font-normal text-gray-350 text-left">Hybrid
</div></div>
</li></ul></div></div>
<div data-target='job-filters.officeGroup'>
<div class='mb-12'><h3 class="text-xl">Msida</h3>
<ul><li class='job-offer-item w-full' data-is-remote='true' data-job-postings-url='https://kwiff.factorial.com/job_posting/crm-manager-318400'>
<div class="text-sm font-bold">CRM Manager &amp; Analyst</div><div class="text-sm text-gray-350">Marketing</div><div class="text-sm text-gray-350">Remote</div>
</li></ul></div></div>`;
  it('reads jobs under their office heading', () => {
    const jobs = parseFactorial(html);
    expect(jobs.map((j) => [j.externalId, j.title, j.location, j.department, j.remote])).toEqual([
      ['318383', 'Backend Engineer', 'London', 'Engineering', false],
      ['318400', 'CRM Manager & Analyst', 'Msida', 'Marketing', true],
    ]);
  });
  it('refuses a key that is not a subdomain', async () => {
    await expect(ADAPTERS.factorial.fetch('kwiff.evil.com/x', async () => '')).rejects.toThrow('Bad Factorial key');
  });
});

describe('parsePrimeEntertainment', () => {
  // Trimmed from primeentgroup.com/jobs.
  const body = `<main>
<article class="group relative"><div><span class="rounded-full px-3 py-1 text-xs bg-coral/15 text-coral">CRM</span><span class="rounded-full bg-mint/20 px-3 py-1 text-xs text-mint">New</span></div>
<h3><a class="after:absolute" href="/jobs/crm">CRM Coordinator - 6 months contract</a></h3>
<dl><div><dt class="sr-only">Location</dt><dd>North Macedonia</dd></div><div><dt class="sr-only">Work type</dt><dd>Hybrid</dd></div><div><dt class="sr-only">Posted</dt><dd>Posted today</dd></div></dl>
<a aria-hidden="true" href="/jobs/crm">View role</a></article>
<article class="group relative"><div><span class="rounded-full px-3 py-1 text-xs">Customer Support</span></div>
<h3><a href="/jobs/support-agent">Support Agent &amp; Chat</a></h3>
<dl><div><dt class="sr-only">Location</dt><dd>Malta</dd></div><div><dt class="sr-only">Work type</dt><dd>Remote</dd></div></dl></article>
</main>`;

  it('reads each card, keeping postedAt unknown', () => {
    const jobs = parsePrimeEntertainment(body);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ externalId: 'crm', title: 'CRM Coordinator - 6 months contract', location: 'North Macedonia', remote: false, department: 'CRM', url: 'https://primeentgroup.com/jobs/crm', postedAt: null });
    expect(jobs[1]).toMatchObject({ externalId: 'support-agent', title: 'Support Agent & Chat', location: 'Malta', remote: true });
  });
});
