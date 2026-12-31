// Rules-first classification of a job title (plus department) into the
// role families and levels the website filters on. Order matters: the first
// family whose pattern matches wins, so specific families come before broad
// ones (Payments before Tech, so "Payments Engineer" is Payments; People
// before Marketing, so "Talent Acquisition" is not marketing).

import { COMPLIANCE_TITLE } from './sectors.js';

export const FAMILIES = [
  'Payments',
  'Compliance',
  'CRM',
  'Trading',
  'Live casino',
  'Retail',
  'Marketing',
  'Sales',
  'Customer support',
  'Finance',
  'Product',
  'Tech',
  'People',
  'Operations',
  'Other',
] as const;
export type Family = (typeof FAMILIES)[number];

export const LEVELS = ['Junior', 'Mid', 'Senior', 'Lead'] as const;
export type Level = (typeof LEVELS)[number];

const FAMILY_RULES: [Family, RegExp][] = [
  // Before Payments and Finance: "Payments Compliance Manager" and "Financial Crime Analyst" are compliance.
  ['Compliance', COMPLIANCE_TITLE],
  ['Payments', /\b(payments?|psp|fraud|chargebacks?|cashier|acquiring|treasury ops|banking ops)\b/i],
  ['Compliance', /\b(responsible gaming|responsible gambling|safer gambling|legal|counsel|licen[cs]ing|data protection|dpo|risk (officer|manager|analyst)|governance|audit)\b/i],
  ['CRM', /\b(crm|retention|vip|player value|lifecycle|loyalty|engagement manager|reactivation|player relations)\b/i],
  ['Trading', /\b(trader|trading|odds|pricing|sportsbook|bookmaker|quant|risk & trading|market maker|in-?play)\b/i],
  // Live-casino studios: presenters, dealers, shufflers (titles come in many languages).
  ['Live casino', /(game presenter|presenter|dealer|croupier|shuffler|live casino|studio (manager|supervisor|operator)|pit boss|moderátor|ведучий|prezentētāj|kāršu|тасуван|프레젠터)/i],
  ['Retail', /(shopmitarbeiter|filial|aushilfe|retail|betting shop|shop (manager|assistant|staff)|venue|bartender|cashier assistant|stadia|catering|chef|kitchen|hospitality)/i],
  ['People', /\b(hr|human resources|people (partner|operations|team)|talent acquisition|talent|recruit(er|ment|ing)|learning & development|office manager|workplace)\b/i],
  ['Marketing', /\b(marketing|affiliates?|seo|ppc|sem|brand|content|copywriter|social media|acquisition|growth|media buy(er|ing)|communications|pr manager|influencer|partnerships?)\b/i],
  ['Sales', /\b(sales|account (manager|executive|director)|business development|bdm|sdr|commercial|key account|go[- ]to[- ]market|partner manager)\b/i],
  ['Customer support', /\b(customer (support|service|care|experience|success)|support (agent|specialist|team)|cs agent|live chat|player support|helpdesk|help desk)\b/i],
  ['Finance', /\b(finance|financial|accountant|accounting|accounts (payable|receivable)|controller|payroll|tax|fp&a|bookkeep|treasury|billing|revenue)\b/i],
  ['Product', /\b(product (manager|owner|lead|director|designer|analyst)|vp of product|ux|ui designer|designer|design lead|game designer|producer|artist|animator|creative director|mathematician|game math)/i],
  ['Tech', /\b(engineer|engineering|developer|devops|sre|qa|tester|test automation|data (scientist|analyst|engineer)|analytics|bi |machine learning|ml|ai|architect|software|frontend|front-end|backend|back-end|full[- ]?stack|it |infrastructure|security|cyber|sysadmin|system administrator|database|dba|cloud|platform|mobile|ios|android|scrum master|technical|technician|network)\b/i],
  ['Operations', /\b(operations|project manager|programme manager|program manager|pmo|business analyst|office|administrat\w*|executive assistant|assistant|facilities|workforce|strategy|operator|coordinator|team manager|trainer|security)\b/i],
];

const LEVEL_RULES: [Level, RegExp][] = [
  ['Lead', /\b(head of|head,|director|vp|vice president|chief|c[tefo]o|lead|principal|manager of managers)\b/i],
  ['Senior', /\b(senior|sr\.?|staff|expert|specialist ii|iii)\b/i],
  ['Junior', /\b(junior|jr\.?|graduate|intern(ship)?|trainee|entry[- ]level|apprentice|assistant|student)\b/i],
];

export function classifyFamily(title: string, department = ''): Family {
  for (const [family, re] of FAMILY_RULES) if (re.test(title)) return family;
  // The department is a weaker signal: only used when the title says nothing.
  for (const [family, re] of FAMILY_RULES) if (department && re.test(department)) return family;
  return 'Other';
}

export function classifyLevel(title: string): Level {
  for (const [level, re] of LEVEL_RULES) if (re.test(title)) return level;
  return 'Mid';
}

// Evergreen "send us your CV" postings: talent pools, open applications,
// expressions of interest. They are not a role anyone is hiring for, so the
// pipeline never stores them. Matched on the title only, and phrased tightly:
// "HR Generalist", "Database Engineer" or "Application Security Analyst"
// must stay.
const GENERIC_POSTING = new RegExp(
  [
    String.raw`\b(open|general|spontaneous|unsolicited|speculative|initiative) (applications?|candidac(y|ies))\b`,
    String.raw`\bopen candidac(y|ies)\b`,
    String.raw`\bfuture (opportunit(y|ies)|roles?|vacanc(y|ies)|openings?)\b`,
    String.raw`\btalent (pool|community|network|pipeline)\b`,
    String.raw`^general interest\b`,
    String.raw`\bexpress(ion)?s? (of|your) interest\b`,
    String.raw`\bspeculative(ly)?\b`,
    String.raw`\bregister with us\b`,
    String.raw`\bsend us your (cv|resume|résumé|application)\b`,
    String.raw`\bdon'?t see (a|the|your) (right )?(role|job|position)\b`,
    String.raw`\bcan'?t find (a|the|your) (right )?(role|job|position)\b`,
    String.raw`\binitiativbewerbung\b`,
    String.raw`\bcandidature spontan[ée]e\b`,
    String.raw`\bcandidatura espont[aá]nea\b`,
    String.raw`\bcandidatura spontanea\b`,
    String.raw`^join (us|our team)( \d{4})?!?$`,
    String.raw`^open day\b`,
  ].join('|'),
  'i',
);

export function isGenericPosting(title: string): boolean {
  return GENERIC_POSTING.test(title.replace(/[‘’]/g, "'").trim());
}
