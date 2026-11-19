import { decodeEntities, descriptionRequest, htmlToText, usableDescription } from './description.js';

const ref = (kind: string, key: string, externalId: string, url = 'https://example.com/job') => ({ kind, key, externalId, url });

describe('htmlToText', () => {
  it('keeps paragraphs and list items, drops tags and scripts', () => {
    const html = '<p>About <strong>us</strong></p><script>x()</script><ul><li>SQL</li><li>Python&nbsp;3</li></ul><p>Pay&amp;perks<br>here</p>';
    expect(htmlToText(html)).toBe('About us\n\n- SQL\n- Python 3\nPay&perks\nhere');
  });

  it('decodes numeric and named entities', () => {
    expect(decodeEntities('&#39;a&#x27; &lt;b&gt; &eacute;')).toBe("'a' <b> &eacute;");
  });
});

describe('descriptionRequest', () => {
  it('reads Greenhouse content, which is HTML escaped as text', () => {
    const req = descriptionRequest(ref('greenhouse', 'geniussports', '8008053003'));
    expect(req.url).toBe('https://boards-api.greenhouse.io/v1/boards/geniussports/jobs/8008053003');
    expect(req.extract(JSON.stringify({ content: '&lt;p&gt;&lt;strong&gt;About Legend&lt;/strong&gt;&lt;/p&gt;&lt;p&gt;Fun &amp;amp; games&lt;/p&gt;' }))).toBe('About Legend\nFun & games');
  });

  it('joins Lever description, lists and closing text', () => {
    const req = descriptionRequest(ref('lever', 'eu:winamax', 'abc'));
    expect(req.url).toBe('https://api.eu.lever.co/v0/postings/winamax/abc');
    const body = JSON.stringify({ descriptionPlain: 'Intro', lists: [{ text: 'REQUISITOS', content: '<li>SQL</li>' }], additionalPlain: 'Outro' });
    expect(req.extract(body)).toBe('Intro\n\nREQUISITOS\n\n- SQL\n\nOutro');
  });

  it('finds the job in an Ashby board', () => {
    const req = descriptionRequest(ref('ashby', 'leovegasgroup', 'b'));
    const body = JSON.stringify({ jobs: [{ id: 'a', descriptionPlain: 'other' }, { id: 'b', descriptionPlain: 'ABOUT THE ROLE' }] });
    expect(req.extract(body)).toBe('ABOUT THE ROLE');
    expect(req.extract(JSON.stringify({ jobs: [] }))).toBe('');
  });

  it('reads SmartRecruiters sections, role first', () => {
    const req = descriptionRequest(ref('smartrecruiters', 'entain', '7'));
    const body = JSON.stringify({ jobAd: { sections: { companyDescription: { title: 'Company', text: '<p>Entain</p>' }, jobDescription: { title: 'Role', text: '<p>Cook</p>' } } } });
    expect(req.extract(body)).toBe('Role\n\nCook\n\nCompany\n\nEntain');
  });

  it('finds the item in a Teamtailor feed', () => {
    const req = descriptionRequest(ref('teamtailor', 'everymatrix', 'g2'));
    expect(req.url).toBe('https://everymatrix.teamtailor.com/jobs.rss');
    const rss = '<rss><channel><item><guid>g1</guid><description>no</description></item><item><guid>g2</guid><description>&lt;p&gt;About us&lt;/p&gt;</description></item></channel></rss>';
    expect(req.extract(rss)).toBe('About us');
  });

  it('reads Personio job descriptions from the XML feed', () => {
    const req = descriptionRequest(ref('personio', 'acme', '12'));
    const xml = '<workzag-jobs><position><id>12</id><jobDescriptions><jobDescription><name>Your tasks</name><value><![CDATA[<ul><li>Ship</li></ul>]]></value></jobDescription></jobDescriptions></position></workzag-jobs>';
    expect(req.extract(xml)).toBe('Your tasks\n\n- Ship');
  });

  it('builds the Workday detail URL from the external path', () => {
    const req = descriptionRequest(ref('workday', 'draftkings.wd1/DraftKings', '/job/Boston/Analyst_JR1'));
    expect(req.url).toBe('https://draftkings.wd1.myworkdayjobs.com/wday/cxs/draftkings/DraftKings/job/Boston/Analyst_JR1');
    expect(req.extract(JSON.stringify({ jobPostingInfo: { jobDescription: '<p>Hi</p>' } }))).toBe('Hi');
  });

  it('sends Workable through the proxy', () => {
    expect(descriptionRequest(ref('workable', 'nuvei', 'DF05')).proxied).toBe(true);
  });

  it('cuts the SuccessFactors job page to the description', () => {
    const req = descriptionRequest(ref('successfactors', 'jobs.amusnet.com', '1163454655', 'https://jobs.amusnet.com/Interactive/job/Sofia-Senior-Game-Artist-1766/1163454655/'));
    expect(req.url).toBe('https://jobs.amusnet.com/Interactive/job/Sofia-Senior-Game-Artist-1766/1163454655/');
    expect(req.extract('<nav>Menu</nav><span class="jobdescription"><p>Create slot art.</p></span><div class="applylink">Apply</div><div id="similar-jobs">More</div>')).toBe('Create slot art.');
  });

  it('reads Recruitis, Rippling and Talentadore descriptions', () => {
    const r = descriptionRequest(ref('recruitis', 'allwyn', '501583', 'https://jobs.recruitis.io/allwyn/501583-x'));
    expect(r.url).toBe('https://allwyn.jobs.recruitis.io/api/jobs?id=501583');
    expect(r.extract(JSON.stringify({ data: { id: '501583', description: '<p>Run partnerships.</p>' } }))).toBe('Run partnerships.');
    const p = descriptionRequest(ref('rippling', 'whitehatgaming', 'u1', 'https://ats.rippling.com/whitehatgaming/jobs/u1'));
    expect(p.extract(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { apiData: { jobPost: { description: { company: '<p>We are</p>', role: '<p>Own payments.</p>' } } } } } })}</script>`)).toBe('Own payments.');
    const t = descriptionRequest(ref('talentadore', 'rR1TqSR', 'MlMNV', 'https://ats.talentadore.com/apply/x/Ab12'));
    expect(t.url).toBe('https://ats.talentadore.com/positions/rR1TqSR/json?v=2');
    expect(t.extract(JSON.stringify({ jobs: [{ id: 'other', description_html: '<p>No</p>' }, { id: 'MlMNV', description_html: '<p>Draw slots.</p>' }] }))).toBe('Draw slots.');
  });

  it('cuts the Breezy page to the description block', () => {
    const req = descriptionRequest(ref('breezy', 'betclic-group', '1', 'https://betclic-group.breezy.hr/p/1'));
    expect(req.url).toBe('https://betclic-group.breezy.hr/p/1');
    expect(req.extract('<nav>Menu</nav><div class="description"><p>WE ARE BETCLIC</p></div><div class="apply">Apply</div>')).toBe('WE ARE BETCLIC');
  });
});

describe('usableDescription', () => {
  it('rejects stubs and caps very long pages', () => {
    expect(usableDescription('too short')).toBeNull();
    expect(usableDescription('x'.repeat(50_000))?.length).toBe(40_000);
  });
});

describe('htmlToText on hostile input', () => {
  it('drops scripts, comments and chrome but keeps the text around them', () => {
    const html = '<head><title>x</title></head><header>Top</header><p>One</p><!-- note --><script>alert(1)</script><SCRIPT type="x">b</SCRIPT><p>Two</p><nav>menu</nav>';
    expect(htmlToText(html)).toBe('Top\nOne\nTwo');
  });

  it('stays linear on pages full of unclosed openers and stray brackets', () => {
    for (const html of ['<script'.repeat(200_000), '<!--'.repeat(300_000), '<'.repeat(1_000_000), '<li'.repeat(300_000), `${'<!--x-->'.repeat(100_000)}<script>`]) {
      const started = performance.now();
      htmlToText(html);
      expect(performance.now() - started).toBeLessThan(1500);
    }
  });
});

describe('descriptionRequest: HiBob, Jobvite, Comeet', () => {
  it('finds a HiBob job in the board, with the company header', () => {
    const req = descriptionRequest({ kind: 'hibob', key: 'paysafe', externalId: 'a1', url: '' });
    expect(req.headers).toEqual({ companyidentifier: 'paysafe' });
    const body = JSON.stringify({ jobAdDetails: [{ id: 'x', description: '<p>Other</p>' }, { id: 'a1', description: '<p>Run payments.</p>', requirements: '<ul><li>SQL</li></ul>' }] });
    expect(req.extract(body)).toContain('Run payments.');
    expect(req.extract(body)).toContain('SQL');
    expect(req.extract(JSON.stringify({ jobAdDetails: [] }))).toBe('');
  });
  it('cuts a Jobvite page to the description block', () => {
    const req = descriptionRequest({ kind: 'jobvite', key: 'pragmaticplay', externalId: 'o1', url: 'https://jobs.jobvite.com/pragmaticplay/job/o1' });
    const html = '<nav>Menu</nav><div class="jv-job-detail-description"><h3>Description</h3><p>Lead the lobby team.</p></div><footer>Legal</footer>';
    const text = req.extract(html);
    expect(text).toContain('Lead the lobby team.');
    expect(text).not.toContain('Legal');
    expect(text).not.toContain('Menu');
  });
  it('reads Comeet details from the position endpoint', () => {
    const req = descriptionRequest({ kind: 'comeet', key: 'E2.001/ABC', externalId: 'E7.47E', url: '' });
    expect(req.url).toBe('https://www.comeet.co/careers-api/2.0/company/E2.001/positions/E7.47E?token=ABC&details=true');
    expect(req.extract(JSON.stringify({ details: [{ name: 'Description', value: '<p>Deliver agile.</p>' }] }))).toContain('Deliver agile.');
  });
  it('reads a Dayforce ad from the page data', () => {
    const req = descriptionRequest({ kind: 'dayforce', key: 'rankgroup/CANDIDATEPORTAL', externalId: '1', url: 'https://jobs.dayforcehcm.com/en-GB/rankgroup/CANDIDATEPORTAL/jobs/1' });
    const data = { props: { pageProps: { jobData: { jobPostingContent: { jobDescription: '<div><p>Welcome guests.</p></div>' } } } } };
    expect(req.extract(`<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></html>`)).toBe('Welcome guests.');
    expect(req.extract('<html></html>')).toBe('');
  });
});
