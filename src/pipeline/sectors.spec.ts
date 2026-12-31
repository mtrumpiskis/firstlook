import { classifyFamily } from './classify.js';
import { regionFor, shownSql } from './location.js';
import { complianceSql, isComplianceRole, isIgaming } from './sectors.js';

describe('isComplianceRole', () => {
  it.each([
    'EEA Head of Compliance & MLRO', 'KYC/KYB Analyst', 'AFC Compliance Officer', 'Anti-Financial Crime Training Specialist',
    'Senior FinCrime & Fraud Analyst', 'Transaction Monitoring Specialist I', 'Director, Sanctions', 'Regulatory Counsel, EMEA',
    'Head of Marketing Compliance', 'Technical Compliance Officer', 'Product Compliance Lead - Remediation',
  ])('keeps %s', (title) => {
    expect(isComplianceRole(title)).toBe(true);
    expect(classifyFamily(title)).toBe('Compliance');
  });

  it.each([
    'Senior Software Engineer - AML - Java', 'Senior Product Manager, KYB', 'Founding Account Executive – AI Financial Crime Platform',
    'Security GRC (Governance, Risk & Compliance) Lead', 'International People Risk & Compliance Lead', 'Senior Regulatory Reporting Analyst',
    'Legal Counsel', 'Credit Risk Analyst', 'Backend Engineer', 'Account Manager',
  ])('leaves out %s', (title) => expect(isComplianceRole(title)).toBe(false));

  it('uses word boundaries Postgres understands', () => {
    expect(complianceSql()).toContain("j.title ~* '\\y(compliance|");
    expect(complianceSql()).not.toContain('\\b');
  });
});

describe('employers outside iGaming', () => {
  it('are fintech and crypto, not the payment providers of iGaming', () => {
    expect(['fintech', 'crypto', 'payments', 'operator'].map(isIgaming)).toEqual([false, false, true, true]);
  });

  it('are left out of every list unless asked for', () => {
    expect(shownSql()).toContain("seg.segment IN ('fintech', 'crypto')");
    expect(shownSql('j', { allSectors: true })).not.toContain('seg.segment');
  });

  it('get no European region for places outside Europe', () => {
    expect(['Jakarta', 'KR - Seoul', 'Seychelles', 'Remote - Bermuda', 'Pakistan, Islamabad', 'Kazakhstan', 'İstanbul, Türkiye'].map((l) => regionFor(l, false)))
      .toEqual(['Asia-Pacific', 'Asia-Pacific', 'Africa', 'Latin America', 'Asia-Pacific', 'Asia-Pacific', 'Turkey']);
  });
});
