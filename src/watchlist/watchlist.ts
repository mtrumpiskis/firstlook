// The seed watchlist: iGaming employers whose hiring-software feed was
// checked live on 18 Nov 2026 (company name confirmed from the feed itself).
// It is upserted on boot; companies added later through the admin MCP live
// only in the database. Career-page scrapers for employers without a public
// feed come next.

export interface WatchlistEntry {
  name: string;
  slug: string;
  segment: 'operator' | 'supplier' | 'platform' | 'affiliate' | 'payments' | 'other';
  hubs: string[];
  sources: { kind: string; key: string }[];
}

export const WATCHLIST: WatchlistEntry[] = [
  { name: 'Betsson Group', slug: 'betsson', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'greenhouse', key: 'betsson' }] },
  { name: 'LeoVegas Group', slug: 'leovegas', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'ashby', key: 'leovegasgroup' }] },
  { name: 'Kindred Group', slug: 'kindred', segment: 'operator', hubs: ['Malta', 'Sweden', 'UK'], sources: [{ kind: 'ashby', key: 'kindred' }] },
  { name: 'Evolution', slug: 'evolution', segment: 'supplier', hubs: ['Malta', 'Georgia', 'Latvia'], sources: [{ kind: 'smartrecruiters', key: 'evolution' }] },
  { name: 'Entain', slug: 'entain', segment: 'operator', hubs: ['UK', 'Gibraltar', 'Bulgaria'], sources: [{ kind: 'smartrecruiters', key: 'entain' }] },
  { name: 'Tipico', slug: 'tipico', segment: 'operator', hubs: ['Malta', 'Germany'], sources: [{ kind: 'smartrecruiters', key: 'tipico' }] },
  { name: 'Playtech', slug: 'playtech', segment: 'supplier', hubs: ['Isle of Man', 'Bulgaria', 'Estonia'], sources: [{ kind: 'smartrecruiters', key: 'playtech' }] },
  { name: 'Sportradar', slug: 'sportradar', segment: 'supplier', hubs: ['Malta', 'Germany', 'UK'], sources: [{ kind: 'smartrecruiters', key: 'sportradar' }] },
  { name: 'Genius Sports', slug: 'genius-sports', segment: 'supplier', hubs: ['UK', 'Bulgaria'], sources: [{ kind: 'greenhouse', key: 'geniussports' }] },
  { name: 'Kaizen Gaming', slug: 'kaizen-gaming', segment: 'operator', hubs: ['Greece', 'Bulgaria'], sources: [{ kind: 'greenhouse', key: 'kaizengaming' }] },
  { name: 'Stoiximan', slug: 'stoiximan', segment: 'operator', hubs: ['Greece'], sources: [{ kind: 'greenhouse', key: 'stoiximan' }] },
  { name: 'Rush Street Interactive', slug: 'rush-street-interactive', segment: 'operator', hubs: ['North America'], sources: [{ kind: 'greenhouse', key: 'rushstreetinteractive' }] },
  { name: 'Soft2Bet', slug: 'soft2bet', segment: 'platform', hubs: ['Malta', 'Cyprus'], sources: [{ kind: 'greenhouse', key: 'soft2bet' }] },
  { name: 'Optimove', slug: 'optimove', segment: 'platform', hubs: ['UK'], sources: [{ kind: 'greenhouse', key: 'optimove' }] },
  { name: 'Lottoland', slug: 'lottoland', segment: 'operator', hubs: ['Gibraltar'], sources: [{ kind: 'greenhouse', key: 'lottoland' }] },
  { name: 'Playson', slug: 'playson', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'ashby', key: 'playson' }] },
  { name: 'Better Collective', slug: 'better-collective', segment: 'affiliate', hubs: ['Malta', 'Serbia'], sources: [{ kind: 'recruitee', key: 'bettercollective' }] },
  { name: 'BGaming', slug: 'bgaming', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'smartrecruiters', key: 'bgaming' }] },
  { name: 'Smartico', slug: 'smartico', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'smartrecruiters', key: 'smartico' }] },
  { name: 'EveryMatrix', slug: 'everymatrix', segment: 'platform', hubs: ['Malta', 'Romania'], sources: [{ kind: 'teamtailor', key: 'everymatrix' }] },
  { name: 'Gentoo Media', slug: 'gentoo-media', segment: 'affiliate', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'gentoomedia' }] },
  { name: 'Glitnor Group', slug: 'glitnor', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'teamtailor', key: 'glitnor' }] },
  { name: 'Hero Gaming', slug: 'hero-gaming', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'herogaming' }] },
  { name: 'Kambi', slug: 'kambi', segment: 'supplier', hubs: ['Malta', 'Sweden', 'UK'], sources: [{ kind: 'teamtailor', key: 'kambi' }] },
  { name: 'Push Gaming', slug: 'push-gaming', segment: 'supplier', hubs: ['UK', 'Malta'], sources: [{ kind: 'teamtailor', key: 'pushgaming' }] },
  { name: 'Rootz', slug: 'rootz', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'rootz' }] },
  { name: 'SOFTSWISS', slug: 'softswiss', segment: 'platform', hubs: ['Malta', 'Poland', 'Serbia'], sources: [{ kind: 'teamtailor', key: 'softswiss' }] },
  { name: 'Svenska Spel', slug: 'svenska-spel', segment: 'operator', hubs: ['Sweden'], sources: [{ kind: 'teamtailor', key: 'svenskaspel' }] },
  { name: 'Novibet', slug: 'novibet', segment: 'operator', hubs: ['Malta', 'Greece'], sources: [{ kind: 'workable', key: 'novibet' }] },
  { name: 'Nuvei', slug: 'nuvei', segment: 'payments', hubs: ['Malta', 'Bulgaria', 'Canada'], sources: [{ kind: 'workable', key: 'nuvei' }] },
];
