// Maps a free-text location to one of the regions the website filters on.
// iGaming hubs first; anything else falls back to the country-level bucket or
// "Other". A job listing several places gets the first hub it mentions.

const REGION_RULES: [string, RegExp][] = [
  ['Malta', /\b(malta|st\.? julian'?s|san [gġ]iljan|sliema|g[zż]ira|ta'? ?xbiex|birkirkara|msida|san gwann|valletta|mriehel|swieqi|pembroke|mosta|qormi|floriana|iklin|paceville|marsa)\b/i],
  ['Cyprus', /\b(cyprus|limassol|nicosia|larnaca|paphos)\b/i],
  ['Gibraltar', /\bgibraltar\b/i],
  ['Isle of Man', /\b(isle of man|douglas)\b/i],
  ['Bulgaria', /\b(bulgaria|sofia|plovdiv|varna)\b/i],
  ['Spain', /\b(spain|barcelona|madrid|m[aá]laga|valencia|seville)\b/i],
  ['Greece', /\b(greece|athens|thessaloniki)\b/i],
  ['UK', /\b(united kingdom|uk|england|london|leeds|manchester|stoke|nottingham|edinburgh|glasgow|belfast)\b/i],
  ['Sweden', /\b(sweden|stockholm|malm[oö]|gothenburg|g[oö]teborg)\b/i],
  ['Serbia', /\b(serbia|belgrade|beograd|novi sad)\b/i],
  ['Poland', /\b(poland|warsaw|warszawa|krak[oó]w|pozna[nń]|wroc[lł]aw|gda[nń]sk)\b/i],
  ['Germany', /\b(germany|deutschland|berlin|munich|m[uü]nchen|hamburg|duisburg|cologne|k[oö]ln|frankfurt)\b/i],
  ['Estonia', /\b(estonia|tallinn|tartu)\b/i],
  ['Ukraine', /\b(ukraine|kyiv|kiev|lviv|kharkiv)\b/i],
  ['Georgia', /\b(tbilisi|batumi)\b/i],
  ['Armenia', /\b(armenia|yerevan)\b/i],
  ['North America', /\b(usa|united states|canada|toronto|new york|new jersey|las vegas|chicago|ontario|pennsylvania|michigan)\b/i],
];

const REMOTE = /\b(remote|anywhere|work from home|home[- ]based|distributed)\b/i;

export function regionFor(location: string, remote: boolean): string {
  // The earliest mention wins, so "Sliema, Malta / London" is Malta.
  let best: { region: string; at: number } | null = null;
  for (const [region, re] of REGION_RULES) {
    const m = re.exec(location);
    if (m && (best === null || m.index < best.at)) best = { region, at: m.index };
  }
  if (best) return best.region;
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
