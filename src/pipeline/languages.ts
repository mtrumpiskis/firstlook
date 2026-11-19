/**
 * Spoken languages a job requires, for the "Language" filter. Two sources:
 * the job title ("Customer Support Agent - Dutch Speaking") and the AI
 * summary's `languages` (read from the full description). Pure functions; the
 * pipeline stores the result in `jobs.languages`.
 *
 * English is stored like any other but left out of the filter: nearly every
 * job wants it, so it would not narrow anything.
 */

/** Canonical name, then other ways feeds and the summary write it. */
const LANGUAGES: [string, ...string[]][] = [
  ['English'],
  ['German', 'Deutsch'],
  ['Dutch', 'Flemish'],
  ['French'],
  ['Italian'],
  ['Spanish', 'Castilian'],
  ['Portuguese'],
  ['Swedish'],
  ['Norwegian'],
  ['Danish'],
  ['Finnish'],
  ['Icelandic'],
  ['Greek'],
  ['Polish'],
  ['Czech'],
  ['Slovak'],
  ['Hungarian'],
  ['Romanian'],
  ['Bulgarian'],
  ['Serbian'],
  ['Croatian'],
  ['Slovenian', 'Slovene'],
  ['Albanian'],
  ['Macedonian'],
  ['Turkish'],
  ['Russian'],
  ['Ukrainian'],
  ['Estonian'],
  ['Latvian'],
  ['Lithuanian'],
  ['Georgian'],
  ['Armenian'],
  ['Maltese'],
  ['Hebrew'],
  ['Arabic'],
  ['Hindi'],
  ['Japanese'],
  ['Korean'],
  ['Chinese', 'Mandarin', 'Cantonese'],
  ['Thai'],
  ['Vietnamese'],
];

export const FILTER_EXCLUDED_LANGUAGES = ['English'];

const ALIASES: { name: string; re: RegExp }[] = LANGUAGES.map(([name, ...other]) => ({
  name,
  // "Czech Republic", "Slovak Republic" are places, not languages.
  re: new RegExp(`\\b(?:${[name, ...other].join('|')})\\b(?!\\s+Republic)`, 'i'),
}));

/** Every known language named in the text, canonical names in list order. */
function namedIn(text: string): string[] {
  return ALIASES.filter((a) => a.re.test(text)).map((a) => a.name);
}

/**
 * Languages a title asks for. A language name anywhere in a title is almost
 * always a requirement ("German Speaking", "Swedish Speaker", "(Italian)",
 * "Country Manager - Greek Market"); a country name is not ("Sweden").
 */
export function languagesInTitle(title: string): string[] {
  return namedIn(title);
}

/**
 * Normalises the AI summary's free-text list ("Fluent German", "English (C1)",
 * "Brazilian Portuguese") to canonical names; unknown entries are dropped.
 */
export function normalizeLanguages(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return namedIn(values.filter((v): v is string => typeof v === 'string').join(' | '));
}

/** What `jobs.languages` holds: title and summary together, no duplicates, sorted. */
export function jobLanguages(title: string, summaryLanguages?: unknown): string[] {
  return [...new Set([...languagesInTitle(title), ...normalizeLanguages(summaryLanguages)])].sort();
}

/** Canonical name for a filter value from the query string, or null if unknown. */
export function canonicalLanguage(value: string): string | null {
  const v = value.trim().toLowerCase();
  return LANGUAGES.find(([name]) => name.toLowerCase() === v)?.[0] ?? null;
}
