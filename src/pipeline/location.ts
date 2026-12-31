// Maps a free-text location to one of the regions the website filters on.
// The site covers Europe only: every European country we see gets its own
// region, everything else lands in a broad non-European bucket that is
// collected (the archive keeps it) but never shown. A job listing several
// places gets the first European one it mentions, so "London / New York" is
// UK and stays visible.

import { OUTSIDE_IGAMING } from './sectors.js';

interface RegionRule {
  name: string;
  /** Case-insensitive names, plus case-sensitive codes ("US", ", MA") that would otherwise match ordinary words. */
  re: RegExp[];
  europe: boolean;
  /** ISO 3166-1 alpha-2, when the region is one country. */
  iso?: string;
}

/** Whole words, accent-aware: a plain \\b treats "ö" or "á" as a word break, so "Malmö" or "Bogotá" would never match. */
const w = (alternatives: string) => new RegExp(`(?<!\\p{L})(?:${alternatives})(?!\\p{L})`, 'iu');

const eu = (name: string, iso: string, ...re: RegExp[]): RegionRule => ({ name, re, europe: true, iso });
const away = (name: string, ...re: RegExp[]): RegionRule => ({ name, re, europe: false });

// US state codes after a comma ("Boston, MA"). DE, MT, AL and IN are left out:
// they are also Germany, Malta, Albania and India.
const US_STATES = 'AK|AZ|AR|CA|CO|CT|FL|GA|HI|ID|IL|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';

const RULES: RegionRule[] = [
  eu('Malta', 'MT', w(String.raw`malta|st\.? julian'?s|san [gġ]iljan|sliema|g[zż]ira|ta'? ?xbiex|birkirkara|msida|san gwann|valletta|mriehel|swieqi|pembroke|mosta|qormi|floriana|iklin|paceville|marsa|piet[aà]`)),
  eu('Cyprus', 'CY', w(String.raw`cyprus|limassol|nicosia|larnaca|paphos`)),
  eu('Gibraltar', 'GI', w('gibraltar')),
  eu('Isle of Man', 'IM', w(String.raw`isle of man|douglas`)),
  eu('Jersey', 'JE', w(String.raw`(?<!new )jersey(?! city)|st\.? helier`)),
  eu('Guernsey', 'GG', w(String.raw`guernsey|st\.? peter port`)),
  eu('Bulgaria', 'BG', w(String.raw`bulgaria|sofia|plovdiv|varna`)),
  eu('Spain', 'ES', w(String.raw`spain|españa|barcelona|madrid|m[aá]laga|marbella|valencia|seville|sevilla|murcia|palma`)),
  eu('Greece', 'GR', w(String.raw`greece|athens|thessaloniki`)),
  eu('UK', 'GB', w(String.raw`united kingdom|uk|great britain|northern ireland|england|scotland|(?<!south )wales|london|leeds|manchester|stoke|nottingham|edinburgh|glasgow|belfast|birmingham|bristol|sheffield|newcastle|liverpool|cardiff|brighton|oxford`)),
  eu('Ireland', 'IE', w(String.raw`(?<!northern )ireland|dublin|cork|galway|limerick|dundalk`), /, IE\b/),
  eu('Sweden', 'SE', w(String.raw`sweden|stockholm|malm[oö]|gothenburg|g[oö]teborg`)),
  eu('Denmark', 'DK', w(String.raw`denmark|copenhagen|k[oø]benhavn|aarhus`)),
  eu('Norway', 'NO', w(String.raw`norway|oslo|bergen`)),
  eu('Finland', 'FI', w(String.raw`finland|helsinki|tampere|espoo`)),
  eu('Estonia', 'EE', w(String.raw`estonia|tallinn|tartu`)),
  eu('Latvia', 'LV', w(String.raw`latvia|riga`)),
  eu('Lithuania', 'LT', w(String.raw`lithuania|vilnius|kaunas`)),
  eu('Poland', 'PL', w(String.raw`poland|warsaw|warszawa|krak[oó]w|pozna[nń]|wroc[lł]aw|gda[nń]sk|katowice|[lł][oó]d[zź]`)),
  eu('Germany', 'DE', w(String.raw`germany|deutschland|berlin|munich|m[uü]nchen|hamburg|duisburg|cologne|k[oö]ln|frankfurt|d[uü]sseldorf|stuttgart|leipzig|eschborn|b[oö]blingen|coburg`)),
  eu('Austria', 'AT', w(String.raw`austria|[oö]sterreich|vienna|wien|graz|linz|salzburg|innsbruck`)),
  eu('Switzerland', 'CH', w(String.raw`switzerland|schweiz|zurich|z[uü]rich|geneva|gen[eè]ve|basel|lausanne|zug`)),
  eu('Netherlands', 'NL', w(String.raw`netherlands|holland|amsterdam|rotterdam|the hague|utrecht|eindhoven|maastricht`)),
  eu('Belgium', 'BE', w(String.raw`belgium|brussels|bruxelles|antwerp|ghent`)),
  eu('Luxembourg', 'LU', w('luxembourg')),
  eu('France', 'FR', w(String.raw`france|paris|bordeaux|lyon|marseille|toulouse|lille|nantes`)),
  eu('Italy', 'IT', w(String.raw`italy|italia|rome|roma|milan|milano|turin|torino|naples|napoli|bologna|florence|firenze|verona|venezia|venice|genova|genoa|pomezia|toscana|lombardia|lazio|veneto|piemonte|sicilia|sardegna|calabria|campania|puglia|umbria|marche|abruzzo|liguria|emilia romagna|reggio emilia|trentino|trento|brindisi|pesaro|pistoia|cologno monzese|cesano boscone|carmagnola|san lazzaro`)),
  eu('Portugal', 'PT', w(String.raw`portugal|lisbon|lisboa|porto`)),
  eu('Czechia', 'CZ', w(String.raw`czechia|czech republic|prague|praha|brno`)),
  eu('Slovakia', 'SK', w(String.raw`slovakia|bratislava|ko[sš]ice`)),
  eu('Hungary', 'HU', w(String.raw`hungary|budapest|debrecen|szeged`)),
  eu('Romania', 'RO', w(String.raw`romania|bucharest|bucure[sș]ti|cluj|ia[sș]i|timi[sș]oara`)),
  eu('Slovenia', 'SI', w(String.raw`slovenia|ljubljana|maribor`), /\bSI - /),
  eu('Croatia', 'HR', w(String.raw`croatia|zagreb|rijeka`)),
  eu('Bosnia', 'BA', w(String.raw`bosnia|sarajevo|mostar|banja luka`)),
  eu('Serbia', 'RS', w(String.raw`serbia|belgrade|beograd|novi sad|ni[sš]`)),
  eu('Montenegro', 'ME', w(String.raw`montenegro|podgorica`)),
  eu('North Macedonia', 'MK', w(String.raw`macedonia|skopje`)),
  eu('Albania', 'AL', w(String.raw`albania|tirana`)),
  eu('Moldova', 'MD', w(String.raw`moldova|chi[sș]in[aă]u`)),
  eu('Ukraine', 'UA', w(String.raw`ukraine|kyiv|kiev|lviv|kharkiv|dnipro|odesa`)),
  eu('Georgia', 'GE', w(String.raw`t'?bilisi|batumi`)),
  eu('Armenia', 'AM', w(String.raw`armenia|yerevan`)),
  eu('Turkey', 'TR', w(String.raw`turkey|t[uü]rkiye|[iİ]stanbul|ankara|izmir`)),
  away('North America', w(String.raw`united states|usa|canada|toronto|vancouver|montreal|ontario|new york|new jersey|las vegas|chicago|pennsylvania|michigan|boston|san francisco|los angeles|miami|atlanta|denver|austin|seattle|philadelphia|tulsa|scottsdale|calgary|burnaby|ohio|texas|florida|california|nevada|arizona|colorado|illinois|massachusetts|virginia|tennessee|north carolina|oklahoma|oregon|indiana|kentucky|louisiana|maryland|minnesota|missouri|wisconsin|connecticut|iowa|alabama|alaska|arkansas|hawaii|idaho|kansas|mississippi|montana|nebraska|new hampshire|new mexico|north dakota|south carolina|south dakota|utah|vermont|west virginia|wyoming|rhode island|washington,? dc`), new RegExp(`\\b(US|USA)\\b|, (${US_STATES})\\b`)),
  away('Latin America', w(String.raw`latam|latin america|mexico|colombia|medell[ií]n|bogot[aá]|argentina|buenos aires|brazil|brasil|s[aã]o pa[uo]lo|rio de janeiro|peru|lima|chile|santiago|uruguay|montevideo|costa rica|panama|bermuda|bahamas|cayman islands|tijuana|aguascalientes`)),
  away('Asia-Pacific', w(String.raw`apac|asia|india|indonesia|jakarta|korea|seoul|pakistan|islamabad|karachi|lahore|kazakhstan|almaty|bangladesh|dhaka|sri lanka|noida|gurugram|gurgaon|bangalore|bengaluru|hyderabad|pune|mumbai|chennai|delhi|philippines|manila|singapore|hong kong|japan|tokyo|china|taiwan|vietnam|thailand|bangkok|chiang mai|malaysia|kuala lumpur|australia|sydney|melbourne|brisbane|perth|nsw|new zealand|auckland`), /, (AU|NZ)\b/),
  away('Africa', w(String.raw`africa|johannesburg|cape town|durban|pretoria|nigeria|lagos|kenya|nairobi|egypt|cairo|morocco|casablanca|abidjan|ivoire|mauritius|seychelles|ghana|accra|uganda|tanzania`)),
  away('Middle East', w(String.raw`israel|tel aviv|dubai|abu dhabi|uae|united arab emirates|saudi|qatar|doha|bahrain|kuwait|jordan`)),
];

const REMOTE = w(String.raw`remote|anywhere|work from home|home[- ]based|distributed`);

/** Regions the site covers: one per European country, plus Remote. */
export const EUROPEAN_REGIONS: { name: string; iso: string }[] = RULES.filter((r) => r.europe).map((r) => ({ name: r.name, iso: r.iso! }));

/** Regions collected but never shown: the site is Europe-only. */
export const OUTSIDE_EUROPE: string[] = RULES.filter((r) => !r.europe).map((r) => r.name);

export const isShownRegion = (region: string) => !OUTSIDE_EUROPE.includes(region);

/**
 * An open job not confirmed by its feed for this long leaves the site: its
 * source has been failing (a board that moved to another hiring system, a
 * company that closed it) or kept it only because the board collapsed. It
 * comes back as soon as a fetch sees it again.
 */
export const STALE_AFTER_DAYS = 7;

/**
 * SQL for "shown on the site": not hidden by an admin, inside Europe, from a
 * source still collected (a switched-off source's jobs would never close),
 * not stale, and not folded into another posting of the same role
 * (`groupedInto`; pass `grouped: true` to keep those, e.g. to redirect them).
 * iGaming employers only: pass `allSectors: true` where the compliance jobs of
 * fintech and crypto employers belong too (see sectors.ts).
 * Constants only, no input.
 */
export function shownSql(alias = 'j', opts: { grouped?: boolean; allSectors?: boolean } = {}): string {
  return `${alias}.hidden = false AND ${alias}.region NOT IN (${OUTSIDE_EUROPE.map((r) => `'${r}'`).join(', ')})`
    + ` AND EXISTS (SELECT 1 FROM sources src WHERE src.id = ${alias}.sourceId AND src.enabled = true)`
    + ` AND (${alias}.removedAt IS NOT NULL OR ${alias}.lastSeenAt > now() - interval '${STALE_AFTER_DAYS} days')`
    + (opts.allSectors ? '' : ` AND NOT EXISTS (SELECT 1 FROM companies seg WHERE seg.id = ${alias}.companyId AND seg.segment IN (${OUTSIDE_IGAMING.map((s) => `'${s}'`).join(', ')}))`)
    + (opts.grouped ? '' : ` AND ${alias}.groupedInto IS NULL`);
}

/** The site's region for a visitor's ISO country code (Cloudflare's CF-IPCountry), if we cover it. */
export function regionForCountry(code: string | undefined): string | null {
  if (!code) return null;
  const iso = code.toUpperCase() === 'UK' ? 'GB' : code.toUpperCase();
  return EUROPEAN_REGIONS.find((r) => r.iso === iso)?.name ?? null;
}

export function regionFor(location: string, remote: boolean): string {
  // The earliest European mention wins; without one, the earliest other one.
  let best: { rule: RegionRule; at: number } | null = null;
  for (const rule of RULES) {
    const hits = rule.re.map((re) => re.exec(location)?.index).filter((i): i is number => i !== undefined);
    if (!hits.length) continue;
    const at = Math.min(...hits);
    const better = best === null || (rule.europe && !best.rule.europe) || (rule.europe === best.rule.europe && at < best.at);
    if (better) best = { rule, at };
  }
  if (best) return best.rule.name;
  if (remote || REMOTE.test(location)) return 'Remote';
  return 'Other';
}

/** Lowercase, accents and punctuation stripped: for fingerprints. */
export function normaliseText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function fingerprint(companyId: string, title: string, region: string): string {
  return `${companyId}|${normaliseText(title)}|${region}`;
}

/**
 * Employers often post one role several times: one requisition per city or
 * per hire, or the same opening on two of their boards. Open jobs of one
 * employer with the same title, region and department are one role on the
 * site: the first seen (then lowest id, so the choice is stable) is shown, the
 * others point at it. Stricter than the repost fingerprint: bracketed text
 * stays ("Customer Support (German)" and "(Italian)" are different jobs), and
 * the department keeps apart same-titled roles in different teams.
 * Returns each job's primary id, or null for the job shown.
 */
export function groupDuplicates(jobs: { id: string; companyId: string; title: string; region: string; department: string; firstSeenAt: Date }[]): Map<string, string | null> {
  const flat = (v: string) => normaliseText(v.replace(/[()]/g, ' '));
  const keyOf = (j: (typeof jobs)[number]) => [j.companyId, flat(j.title), j.region, flat(j.department)].join('|');
  const primary = new Map<string, (typeof jobs)[number]>();
  for (const j of jobs) {
    const p = primary.get(keyOf(j));
    if (!p || j.firstSeenAt < p.firstSeenAt || (j.firstSeenAt.getTime() === p.firstSeenAt.getTime() && j.id < p.id)) primary.set(keyOf(j), j);
  }
  return new Map(jobs.map((j) => {
    const p = primary.get(keyOf(j))!;
    return [j.id, p.id === j.id ? null : p.id];
  }));
}

/**
 * One card's location for a role posted in several places: each distinct
 * place once, in order. Past `max` places the rest is a count: a shop role
 * posted for 180 towns must not fill the card.
 */
export function joinLocations(locations: string[], max = 3): string {
  const places: string[] = [];
  for (const l of locations.flatMap((x) => x.split(' / '))) {
    const t = l.trim();
    if (t && !places.some((p) => p.toLowerCase() === t.toLowerCase())) places.push(t);
  }
  const shown = places.slice(0, max).join(' / ');
  return places.length > max ? `${shown} +${places.length - max} more` : shown;
}

/** The first place of a (possibly combined) location, for structured data. */
export const firstPlace = (location: string) => location.split(' / ')[0].replace(/ \+\d+ more$/, '').trim();
