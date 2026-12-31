// Employers outside iGaming (fintech, payments companies, crypto). The site is
// about iGaming, so only their compliance jobs are collected, and those show
// only on /compliance-jobs, their own pages and the employer's page: never in
// the iGaming lists, counts, feed or daily email (`shownSql` leaves them out).

/** Company segments that are not iGaming employers. 'payments' is iGaming's own payment providers. */
export const OUTSIDE_IGAMING: string[] = ['fintech', 'crypto'];

export const isIgaming = (segment: string) => !OUTSIDE_IGAMING.includes(segment);

// Both patterns also run in Postgres (`complianceSql`): keep to alternatives,
// groups, `?`, character classes and \b, which mean the same in both.
const ROLE = String.raw`\b(compliance|aml|amlo|mlro|kyc|kyb|cdd|edd|afc|financial[- ]crimes?|fin ?crime|money laundering|sanctions|transaction monitoring|regulatory)\b`;
// Building, selling or reporting on compliance products is another job.
const NOT_ROLE = String.raw`\b(engineer|engineering|developer|software|architect|data scientist|data science|analytics|product (manager|lead|owner|analyst|designer)|kyc product|account executive|account manager|sales|implementation|employee relations|people risk|security|technical (lead|governance)|lifecycle|regulatory reporting)\b`;

/** Compliance, AML, KYC, sanctions, financial crime and regulatory titles. */
export const COMPLIANCE_TITLE = new RegExp(ROLE, 'i');
const NOT_COMPLIANCE_TITLE = new RegExp(NOT_ROLE, 'i');

/** A job whose work is compliance, not one that builds or sells tools for it. */
export const isComplianceRole = (title: string) => COMPLIANCE_TITLE.test(title) && !NOT_COMPLIANCE_TITLE.test(title);

const pg = (pattern: string) => pattern.replaceAll('\\b', '\\y');

/** isComplianceRole as SQL. Constants only, no input. */
export const complianceSql = (alias = 'j') => `(${alias}.title ~* '${pg(ROLE)}' AND ${alias}.title !~* '${pg(NOT_ROLE)}')`;
