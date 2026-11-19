import { describe, expect, it } from 'vitest';
import { canonicalLanguage, jobLanguages, languagesInTitle, normalizeLanguages } from './languages.js';

describe('languagesInTitle', () => {
  it('reads the language a title asks for', () => {
    expect(languagesInTitle('Customer Service Agent - Dutch Speaking')).toEqual(['Dutch']);
    expect(languagesInTitle('Customer Service Agent - Swedish Speaker_JR107279')).toEqual(['Swedish']);
    expect(languagesInTitle('Compliance Manager (German-speaking)')).toEqual(['German']);
    expect(languagesInTitle('VIP Host with Italian and French')).toEqual(['French', 'Italian']);
    expect(languagesInTitle('Kundenberater (m/w/d) Deutsch')).toEqual(['German']);
    expect(languagesInTitle('Country Manager - Greek Market')).toEqual(['Greek']);
  });

  it('ignores countries and plain titles', () => {
    expect(languagesInTitle('Junior Community Manager (Sweden)')).toEqual([]);
    expect(languagesInTitle('Senior Backend Engineer')).toEqual([]);
    expect(languagesInTitle('Store Manager - Czech Republic')).toEqual([]);
    expect(languagesInTitle('Polishing the Product: Senior Designer')).toEqual([]);
  });
});

describe('normalizeLanguages', () => {
  it('maps the summary list to canonical names', () => {
    expect(normalizeLanguages(['Fluent German', 'English (C1)', 'Brazilian Portuguese', 'Mandarin'])).toEqual(['English', 'German', 'Portuguese', 'Chinese']);
  });

  it('drops unknown entries and bad input', () => {
    expect(normalizeLanguages(['Klingon', 42])).toEqual([]);
    expect(normalizeLanguages(null)).toEqual([]);
    expect(normalizeLanguages('German')).toEqual([]);
  });
});

describe('jobLanguages', () => {
  it('merges title and summary without duplicates, sorted', () => {
    expect(jobLanguages('Customer Support (Dutch)', ['Dutch', 'English'])).toEqual(['Dutch', 'English']);
    expect(jobLanguages('Trader', undefined)).toEqual([]);
  });
});

describe('canonicalLanguage', () => {
  it('accepts known names in any case', () => {
    expect(canonicalLanguage('german')).toBe('German');
    expect(canonicalLanguage(' Dutch ')).toBe('Dutch');
    expect(canonicalLanguage('Flemish')).toBeNull();
    expect(canonicalLanguage("x'); drop")).toBeNull();
  });
});
