import { describe, expect, it } from 'vitest';
import { workTags, canonicalEmployment, canonicalWorkplace, employmentFrom, employmentInTitle, jobEmployment, jobWorkplace, workplaceFrom, type WorkTypeInput } from './worktype.js';

const job = (over: Partial<WorkTypeInput> = {}): WorkTypeInput => ({
  title: 'Backend Engineer', location: 'Sliema, Malta', remote: false, region: 'Malta', feedWorkplace: '', feedEmployment: '', ...over,
});

describe('workplaceFrom', () => {
  it('reads what hiring systems publish', () => {
    expect(workplaceFrom('Hybrid')).toBe('hybrid');
    expect(workplaceFrom('ON_SITE')).toBe('onsite');
    expect(workplaceFrom('onsite')).toBe('onsite');
    expect(workplaceFrom('On-site')).toBe('onsite');
    expect(workplaceFrom('REMOTE')).toBe('remote');
    expect(workplaceFrom('fully')).toBe('remote');
    expect(workplaceFrom('remote-location')).toBe('remote');
  });
  it('reads the summary', () => {
    expect(workplaceFrom('Hybrid, 3 office days')).toBe('hybrid');
    expect(workplaceFrom('Fully remote')).toBe('remote');
    expect(workplaceFrom('2 days remote, 3 days in the office')).toBe('hybrid');
    expect(workplaceFrom('Office-based')).toBe('onsite');
    expect(workplaceFrom('Fully office-based')).toBe('onsite');
  });
  it('leaves placeholders unknown', () => {
    for (const v of ['none', 'unspecified', 'Flexible hours', '', null, undefined, 3]) expect(workplaceFrom(v)).toBeNull();
  });
});

describe('employmentFrom', () => {
  it('reads what hiring systems publish', () => {
    expect(employmentFrom('Fixed-term contract')).toBe('contract');
    expect(employmentFrom('Permanent contract')).toBe('full-time');
    expect(employmentFrom('fulltime_permanent')).toBe('full-time');
    expect(employmentFrom('fulltime_fixed_term')).toBe('contract');
    expect(employmentFrom('permanent part-time')).toBe('part-time');
    expect(employmentFrom('Employee FTC')).toBe('contract');
    expect(employmentFrom('Temp')).toBe('contract');
    expect(employmentFrom('Temps plein')).toBe('full-time');
    expect(employmentFrom('PartTime')).toBe('part-time');
    expect(employmentFrom('Intern')).toBe('internship');
    expect(employmentFrom('freelance')).toBe('contract');
    expect(employmentFrom('B2B contract')).toBe('contract');
  });
  it('leaves vague values unknown', () => {
    for (const v of ['Employee', 'Other', 'Autres', '', null]) expect(employmentFrom(v)).toBeNull();
  });
  it('does not read "International" as an internship', () => {
    expect(employmentFrom('International team, full-time')).toBe('full-time');
  });
});

describe('employmentInTitle', () => {
  it('finds contract terms', () => {
    expect(employmentInTitle('Freelance Translator (German)')).toBe('contract');
    expect(employmentInTitle('HR Coordinator - Maternity Cover')).toBe('contract');
    expect(employmentInTitle('Data Analyst (Contract)')).toBe('contract');
    expect(employmentInTitle('QA Engineer - 6 month contract')).toBe('contract');
    expect(employmentInTitle('Payments Specialist - Contract')).toBe('contract');
    expect(employmentInTitle('Fixed-Term Legal Counsel')).toBe('contract');
  });
  it('does not mistake jobs about contracts for contract jobs', () => {
    expect(employmentInTitle('Contract Manager')).toBeNull();
    expect(employmentInTitle('Commercial Contracts Lawyer')).toBeNull();
    expect(employmentInTitle('Trainee Dealer')).toBeNull();
    expect(employmentInTitle('International Payments Lead')).toBeNull();
  });
  it('finds internships and part-time roles', () => {
    expect(employmentInTitle('Marketing Intern')).toBe('internship');
    expect(employmentInTitle('Summer Internship - Data')).toBe('internship');
    expect(employmentInTitle('Customer Support Agent (Part-Time)')).toBe('part-time');
    expect(employmentInTitle('Stage - Data Analytics F/H')).toBe('internship');
    expect(employmentInTitle('Alternance - Chargé Marketing')).toBe('internship');
    expect(employmentInTitle('Stage Manager')).toBeNull();
  });
});

describe('jobWorkplace', () => {
  it('is null when nothing says', () => expect(jobWorkplace(job())).toBeNull());
  it('takes the hiring system field', () => expect(jobWorkplace(job({ feedWorkplace: 'Hybrid' }))).toBe('hybrid'));
  it('reads the title and location', () => {
    expect(jobWorkplace(job({ location: 'Hybrid, Sliema' }))).toBe('hybrid');
    expect(jobWorkplace(job({ title: 'Support Agent (On-site)' }))).toBe('onsite');
  });
  it('lets the summary refine a default on-site', () => {
    expect(jobWorkplace(job({ feedWorkplace: 'onsite', summaryWorkArrangement: 'Hybrid, 2 office days' }))).toBe('hybrid');
  });
  it('is remote whenever the job is', () => {
    expect(jobWorkplace(job({ remote: true, feedWorkplace: 'onsite' }))).toBe('remote');
    expect(jobWorkplace(job({ region: 'Remote' }))).toBe('remote');
  });
});

describe('jobEmployment', () => {
  it('is null when nothing says', () => expect(jobEmployment(job())).toBeNull());
  it('prefers the more specific term', () => {
    expect(jobEmployment(job({ feedEmployment: 'Full-time', title: 'Analyst (Fixed-term)' }))).toBe('contract');
    expect(jobEmployment(job({ feedEmployment: 'Full-time', summaryEmploymentType: 'Fixed-term contract, 12 months' }))).toBe('contract');
    expect(jobEmployment(job({ feedEmployment: 'Full-time' }))).toBe('full-time');
  });
});

describe('canonical filter values', () => {
  it('accepts keys and labels', () => {
    expect(canonicalWorkplace('hybrid')).toBe('hybrid');
    expect(canonicalWorkplace('On-site')).toBe('onsite');
    expect(canonicalWorkplace('office')).toBeNull();
    expect(canonicalEmployment('contract')).toBe('contract');
    expect(canonicalEmployment('Contract / freelance')).toBe('contract');
    expect(canonicalEmployment('gig')).toBeNull();
  });
});

describe('workTags', () => {
  const tags = (over: Partial<Parameters<typeof workTags>[0]>) => workTags({ location: 'Malta', remote: false, workplace: null, employment: null, ...over });
  it('adds nothing for on-site, full-time or unknown', () => {
    expect(tags({})).toEqual([]);
    expect(tags({ workplace: 'onsite', employment: 'full-time' })).toEqual([]);
  });
  it('names hybrid, remote and non-standard terms', () => {
    expect(tags({ workplace: 'hybrid', employment: 'contract' })).toEqual(['Hybrid', 'Contract']);
    expect(tags({ workplace: 'remote' })).toEqual(['Remote']);
    expect(tags({ workplace: 'remote', location: 'Remote, Spain' })).toEqual([]);
    expect(tags({ employment: 'internship' })).toEqual(['Internship']);
  });
});
