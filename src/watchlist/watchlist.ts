// The seed watchlist: iGaming employers whose hiring-software feed was
// checked live on 18 Nov 2026 (company name confirmed from the feed itself).
// It is upserted on boot; companies added later through the admin MCP live
// only in the database. Career-page scrapers for employers without a public
// feed come next; docs/agents/sources.md lists the ones found so far.
// Domains (for logos) were checked on 18 Nov 2026. Left out on purpose:
// Gaming Corps (its site ships WordPress's default icon) and Catena Media
// (blocks bots, and Google's copy is white on transparent).

export interface WatchlistEntry {
  name: string;
  slug: string;
  /** Website domain for the logo. Left out where the site has no usable icon. */
  domain?: string;
  segment: 'operator' | 'supplier' | 'platform' | 'affiliate' | 'payments' | 'recruiter' | 'other';
  hubs: string[];
  sources: { kind: string; key: string }[];
}

export const WATCHLIST: WatchlistEntry[] = [
  { name: 'White Swan Predicts', slug: 'white-swan-predicts', segment: 'supplier', hubs: ['UK'], sources: [{ kind: 'pinpoint', key: 'whiteswandata' }] },
  { name: 'QTech Games', slug: 'qtech-games', domain: 'qtechgames.com', segment: 'platform', hubs: ['Spain', 'Sweden'], sources: [{ kind: 'teamtailor', key: 'jobs.qtechgames.com' }] },
  { name: 'DinoTech', slug: 'dinotech', segment: 'platform', hubs: ['Malta', 'North Macedonia'], sources: [{ kind: 'teamtailor', key: 'dinotech' }] },
  { name: 'iTalent PLUS (recruiter)', slug: 'italentplus', segment: 'recruiter', hubs: ['Malta', 'Gibraltar'], sources: [{ kind: 'teamtailor', key: 'italentplus' }] },
  { name: 'Betsson Group', slug: 'betsson', domain: 'betssongroup.com', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'greenhouse', key: 'betsson' }] },
  { name: 'LeoVegas Group', slug: 'leovegas', domain: 'leovegasgroup.com', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'ashby', key: 'leovegasgroup' }] },
  { name: 'Evolution', slug: 'evolution', domain: 'evolution.com', segment: 'supplier', hubs: ['Malta', 'Georgia', 'Latvia'], sources: [{ kind: 'smartrecruiters', key: 'evolution' }] },
  { name: 'Entain', slug: 'entain', domain: 'entaingroup.com', segment: 'operator', hubs: ['UK', 'Gibraltar', 'Bulgaria'], sources: [{ kind: 'smartrecruiters', key: 'entain' }] },
  { name: 'Tipico', slug: 'tipico', domain: 'tipico.com', segment: 'operator', hubs: ['Malta', 'Germany'], sources: [{ kind: 'smartrecruiters', key: 'tipico' }] },
  { name: 'Prime Entertainment', slug: 'prime-entertainment', domain: 'primeentgroup.com', segment: 'operator', hubs: ['Malta', 'North Macedonia'], sources: [{ kind: 'prime_entertainment', key: 'primeentgroup' }] },
  { name: 'Eeze', slug: 'eeze', domain: 'eeze.com', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'careers.eeze.com' }] },
  { name: 'Booming Games', slug: 'booming-games', domain: 'booming-games.com', segment: 'supplier', hubs: ['Malta', 'Gibraltar', 'Spain'], sources: [{ kind: 'personio', key: 'booming-games' }] },
  { name: 'FUNNZ', slug: 'funnz', domain: 'funnz.io', segment: 'operator', hubs: ['Malta', 'Spain'], sources: [{ kind: 'teamtailor', key: 'careers.funnz.io' }] },
  { name: 'GlobalBet', slug: 'globalbet', domain: 'globalbet.com', segment: 'platform', hubs: ['Malta', 'Austria', 'Bosnia and Herzegovina', 'Ukraine'], sources: [{ kind: 'bamboohr', key: 'mediastream' }] },
  { name: 'NEXT.io', slug: 'next-io', domain: 'next.io', segment: 'other', hubs: ['Malta', 'UK'], sources: [{ kind: 'bamboohr', key: 'igamingidol' }] },
  { name: 'Andaria', slug: 'andaria', domain: 'andaria.com', segment: 'payments', hubs: ['Malta', 'UK'], sources: [{ kind: 'bamboohr', key: 'andaria' }] },
  { name: 'Playtech', slug: 'playtech', domain: 'playtech.com', segment: 'supplier', hubs: ['Isle of Man', 'Bulgaria', 'Estonia'], sources: [{ kind: 'smartrecruiters', key: 'playtech' }] },
  { name: 'Sportradar', slug: 'sportradar', domain: 'sportradar.com', segment: 'supplier', hubs: ['Malta', 'Germany', 'UK'], sources: [{ kind: 'smartrecruiters', key: 'sportradar' }] },
  { name: 'Genius Sports', slug: 'genius-sports', domain: 'geniussports.com', segment: 'supplier', hubs: ['UK', 'Bulgaria'], sources: [{ kind: 'greenhouse', key: 'geniussports' }] },
  { name: 'Kaizen Gaming', slug: 'kaizen-gaming', domain: 'kaizengaming.com', segment: 'operator', hubs: ['Greece', 'Bulgaria'], sources: [{ kind: 'hibob', key: 'kaizengaming' }] },
  { name: 'Stoiximan', slug: 'stoiximan', domain: 'stoiximan.gr', segment: 'operator', hubs: ['Greece'], sources: [{ kind: 'workable', key: 'stoiximan' }] },
  { name: 'Rush Street Interactive', slug: 'rush-street-interactive', domain: 'rushstreetinteractive.com', segment: 'operator', hubs: ['North America'], sources: [{ kind: 'greenhouse', key: 'rushstreetinteractive' }] },
  { name: 'Soft2Bet', slug: 'soft2bet', domain: 'soft2bet.com', segment: 'platform', hubs: ['Malta', 'Cyprus'], sources: [{ kind: 'greenhouse', key: 'soft2bet' }] },
  { name: 'Optimove', slug: 'optimove', domain: 'optimove.com', segment: 'platform', hubs: ['UK'], sources: [{ kind: 'greenhouse', key: 'optimove' }] },
  { name: 'Lottoland', slug: 'lottoland', domain: 'lottoland.com', segment: 'operator', hubs: ['Gibraltar'], sources: [{ kind: 'greenhouse', key: 'lottoland' }] },
  { name: 'Playson', slug: 'playson', domain: 'playson.com', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'ashby', key: 'playson' }] },
  { name: 'Better Collective', slug: 'better-collective', domain: 'bettercollective.com', segment: 'affiliate', hubs: ['Malta', 'Serbia'], sources: [{ kind: 'recruitee', key: 'bettercollective' }] },
  { name: 'BGaming', slug: 'bgaming', domain: 'bgaming.com', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'smartrecruiters', key: 'bgaming' }] },
  { name: 'Smartico', slug: 'smartico', domain: 'smartico.ai', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'smartrecruiters', key: 'smartico' }] },
  { name: 'GRID Esports', slug: 'grid-esports', domain: 'grid.gg', segment: 'supplier', hubs: ['Poland'], sources: [{ kind: 'recruitee', key: 'grid' }] },
  { name: 'NetRefer', slug: 'netrefer', domain: 'netrefer.com', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'hrnetrefer' }] },
  { name: 'Next Lotto', slug: 'next-lotto', domain: 'nextlotto.de', segment: 'operator', hubs: ['Germany'], sources: [{ kind: 'teamtailor', key: 'nextlottogmbh' }] },
  { name: 'iGaming.com', slug: 'igaming-com', domain: 'igaming.com', segment: 'affiliate', hubs: ['Germany'], sources: [{ kind: 'personio', key: 'igaming' }] },
  { name: 'Ecommpay', slug: 'ecommpay', domain: 'ecommpay.com', segment: 'payments', hubs: ['Latvia', 'Cyprus', 'UK'], sources: [{ kind: 'teamtailor', key: 'ecommpay' }] },
  { name: 'Pragmatic Play', slug: 'pragmatic-play', domain: 'pragmaticplay.com', segment: 'supplier', hubs: ['Malta', 'Bulgaria', 'Gibraltar'], sources: [{ kind: 'jobvite', key: 'pragmaticplay' }] },
  { name: 'evoke (888)', slug: 'evoke', domain: 'evokegaming.com', segment: 'operator', hubs: ['Gibraltar', 'UK', 'Romania'], sources: [{ kind: 'comeet', key: 'E2.001/2E1E65019E98A3E6519E98A311461427' }] },
  { name: 'Paysafe', slug: 'paysafe', domain: 'paysafe.com', segment: 'payments', hubs: ['Bulgaria', 'Ireland', 'UK'], sources: [{ kind: 'hibob', key: 'paysafe' }] },
  { name: 'Rank Group', slug: 'rank-group', domain: 'rank.com', segment: 'operator', hubs: ['UK', 'Spain', 'Gibraltar'], sources: [{ kind: 'dayforce', key: 'rankgroup/CANDIDATEPORTAL' }] },
  { name: 'Enteractive', slug: 'enteractive', domain: 'enteractive.com', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'enteractive' }] },
  { name: 'Gamingtec', slug: 'gamingtec', domain: 'gamingtec.com', segment: 'platform', hubs: ['Cyprus', 'Armenia'], sources: [{ kind: 'bamboohr', key: 'gamingtec' }] },
  { name: 'QuinnBet', slug: 'quinnbet', segment: 'operator', hubs: ['Gibraltar', 'Ireland'], sources: [{ kind: 'bamboohr', key: 'quinnbet' }] },
  { name: 'Allwyn Lottery Solutions', slug: 'allwyn-lottery-solutions', domain: 'allwyn.com', segment: 'supplier', hubs: ['UK'], sources: [{ kind: 'workable', key: 'allwynls' }] },
  { name: 'Logifuture', slug: 'logifuture', domain: 'logifuture.com', segment: 'platform', hubs: ['Romania'], sources: [{ kind: 'workable', key: 'logifuture' }] },
  { name: 'Platin Gaming', slug: 'platin-gaming', domain: 'platingaming.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'smartrecruiters', key: 'PlatinGaming' }] },
  { name: 'bet365', slug: 'bet365', domain: 'bet365.com', segment: 'operator', hubs: ['Malta', 'UK'], sources: [{ kind: 'smartrecruiters', key: 'Bet3651' }] },
  { name: 'JOI Gaming', slug: 'joi-gaming', domain: 'joigaming.eu', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'joigaming' }] },
  { name: 'Rhino Entertainment', slug: 'rhino-entertainment', segment: 'operator', hubs: ['Malta', 'North Macedonia', 'Spain'], sources: [{ kind: 'workable', key: 'rhino-entertainment' }] },
  { name: 'WPT Global', slug: 'wpt-global', domain: 'wptglobal.com', segment: 'operator', hubs: ['Malta', 'Spain', 'Poland', 'Portugal', 'UK'], sources: [{ kind: 'workable', key: 'wpt-global' }] },
  { name: 'Game Lounge', slug: 'game-lounge', domain: 'gamelounge.com', segment: 'affiliate', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'gamelounge' }] },
  { name: 'BetStarters', slug: 'betstarters', domain: 'betstarters.com', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'betstarters' }] },
  { name: 'Stakemate', slug: 'stakemate', domain: 'stakemate.com', segment: 'operator', hubs: ['Malta', 'UK'], sources: [{ kind: 'workable', key: 'stakemate' }] },
  { name: 'Bally’s Intralot', slug: 'ballys-intralot', domain: 'intralot.com', segment: 'supplier', hubs: ['Greece', 'Malta', 'UK'], sources: [{ kind: 'recruitee', key: 'ballysintralotsa' }] },
  { name: 'Nordplay Group', slug: 'nordplay', domain: 'nordplay.com', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'teamtailor', key: 'careers.nordplay.com' }] },
  { name: 'Finnplay', slug: 'finnplay', domain: 'finnplay.com', segment: 'supplier', hubs: ['Finland', 'Estonia'], sources: [{ kind: 'teamtailor', key: 'finnplay' }] },
  { name: 'SkillOnNet', slug: 'skillonnet', domain: 'skillonnet.com', segment: 'operator', hubs: ['Cyprus', 'Greece', 'Portugal', 'Spain'], sources: [{ kind: 'teamtailor', key: 'skillonnet-1744715103' }] },
  { name: 'EveryMatrix', slug: 'everymatrix', domain: 'everymatrix.com', segment: 'platform', hubs: ['Malta', 'Romania'], sources: [{ kind: 'teamtailor', key: 'everymatrix' }] },
  { name: 'Gentoo Media', slug: 'gentoo-media', domain: 'gentoomedia.com', segment: 'affiliate', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'gentoomedia' }] },
  { name: 'Glitnor Group', slug: 'glitnor', domain: 'lckygroup.com', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'teamtailor', key: 'glitnor' }] },
  { name: 'Hero Gaming', slug: 'hero-gaming', domain: 'herogaming.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'herogaming' }] },
  { name: 'Kambi', slug: 'kambi', domain: 'kambi.com', segment: 'supplier', hubs: ['Malta', 'Sweden', 'UK'], sources: [{ kind: 'teamtailor', key: 'kambi' }] },
  { name: 'Push Gaming', slug: 'push-gaming', domain: 'pushgaming.com', segment: 'supplier', hubs: ['UK', 'Malta'], sources: [{ kind: 'teamtailor', key: 'pushgaming' }] },
  { name: 'Rootz', slug: 'rootz', domain: 'rootz.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'teamtailor', key: 'rootz' }] },
  { name: 'SOFTSWISS', slug: 'softswiss', domain: 'softswiss.com', segment: 'platform', hubs: ['Malta', 'Poland', 'Serbia'], sources: [{ kind: 'teamtailor', key: 'softswiss' }] },
  { name: 'Svenska Spel', slug: 'svenska-spel', domain: 'svenskaspel.se', segment: 'operator', hubs: ['Sweden'], sources: [{ kind: 'teamtailor', key: 'svenskaspel' }] },
  { name: 'Novibet', slug: 'novibet', domain: 'novibet.com', segment: 'operator', hubs: ['Malta', 'Greece'], sources: [{ kind: 'workable', key: 'novibet' }] },
  { name: 'Nuvei', slug: 'nuvei', domain: 'nuvei.com', segment: 'payments', hubs: ['Malta', 'Bulgaria', 'Canada'], sources: [{ kind: 'workable', key: 'nuvei' }] },
  // Added 18 Nov 2026 after a sweep of ~1,000 ATS slugs and ~200 careers
  // pages. Every key below answered live with this company's own jobs.
  // Operators: Europe
  { name: 'Videoslots', slug: 'videoslots', domain: 'videoslots.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'videoslots' }] },
  { name: 'Bethard Group', slug: 'bethard', domain: 'bethard.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'bethard' }] },
  { name: 'Casumo', slug: 'casumo', domain: 'casumo.com', segment: 'operator', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'casumo' }] },
  { name: 'Paf', slug: 'paf', domain: 'paf.com', segment: 'operator', hubs: ['Finland', 'Malta', 'Spain'], sources: [{ kind: 'teamtailor', key: 'careers.aboutpaf.com' }] },
  { name: 'ComeOn Group', slug: 'comeon-group', domain: 'comeon.com', segment: 'operator', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'workable', key: 'comeon-group' }] },
  { name: 'Lindar Media (MrQ)', slug: 'lindar', domain: 'mrq.com', segment: 'operator', hubs: ['UK'], sources: [{ kind: 'teamtailor', key: 'careers.lindar.com' }] },
  { name: 'BoyleSports', slug: 'boylesports', domain: 'boylesports.com', segment: 'operator', hubs: ['Ireland', 'UK'], sources: [{ kind: 'teamtailor', key: 'boylesports' }] },
  { name: 'Smarkets', slug: 'smarkets', domain: 'smarkets.com', segment: 'operator', hubs: ['UK'], sources: [{ kind: 'ashby', key: 'smarkets' }] },
  { name: 'Winamax', slug: 'winamax', domain: 'winamax.fr', segment: 'operator', hubs: ['France'], sources: [{ kind: 'lever', key: 'winamax' }] },
  { name: 'PMU', slug: 'pmu', domain: 'pmu.fr', segment: 'operator', hubs: ['France'], sources: [{ kind: 'teamtailor', key: 'pmu' }] },
  { name: 'Danske Spil', slug: 'danske-spil', domain: 'danskespil.dk', segment: 'operator', hubs: ['Denmark'], sources: [{ kind: 'teamtailor', key: 'danskespil' }] },
  { name: 'Napoleon Games', slug: 'napoleon-games', domain: 'napoleongames.be', segment: 'operator', hubs: ['Belgium'], sources: [{ kind: 'greenhouse', key: 'napoleon' }] },
  { name: 'ZEAL Network', slug: 'zeal-network', domain: 'zealnetwork.de', segment: 'operator', hubs: ['Germany', 'UK'], sources: [{ kind: 'ashby', key: 'zeal-network' }] },
  { name: 'Gamdom', slug: 'gamdom', domain: 'gamdom.com', segment: 'operator', hubs: ['Remote'], sources: [{ kind: 'teamtailor', key: 'gamdom' }] },
  { name: 'Superbet', slug: 'superbet', domain: 'superbet.com', segment: 'operator', hubs: ['Romania', 'Malta', 'UK'], sources: [{ kind: 'greenhouse', key: 'super' }] },
  { name: 'Betclic Group', slug: 'betclic', domain: 'betclic.com', segment: 'operator', hubs: ['France', 'Malta', 'Portugal'], sources: [{ kind: 'breezy', key: 'betclic-group' }] },
  { name: 'LiveScore Group', slug: 'livescore', domain: 'livescore.com', segment: 'operator', hubs: ['UK', 'Malta'], sources: [{ kind: 'greenhouse', key: 'livescore9' }] },
  { name: 'tombola', slug: 'tombola', domain: 'tombola.co.uk', segment: 'operator', hubs: ['UK'], sources: [{ kind: 'teamtailor', key: 'tombola' }] },
  { name: 'Coolbet', slug: 'coolbet', domain: 'coolbet.com', segment: 'operator', hubs: ['Estonia'], sources: [{ kind: 'teamtailor', key: 'coolbet' }] },
  { name: 'Allwyn UK', slug: 'allwyn-uk', domain: 'allwyn.co.uk', segment: 'operator', hubs: ['UK'], sources: [{ kind: 'workable', key: 'allwynuk' }] },
  { name: 'CoinPoker', slug: 'coinpoker', domain: 'coinpoker.com', segment: 'operator', hubs: ['Remote'], sources: [{ kind: 'teamtailor', key: 'coinpoker' }] },
  { name: 'Flutter UK & Ireland (Sky Bet, Paddy Power)', slug: 'flutter-uki', domain: 'flutter.com', segment: 'operator', hubs: ['UK', 'Ireland', 'Gibraltar'], sources: [{ kind: 'workday', key: 'flutterbe.wd3/FlutterUKI_External' }] },
  { name: 'Betway (Super Group)', slug: 'betway', domain: 'betway.com', segment: 'operator', hubs: ['Malta', 'South Africa', 'Guernsey'], sources: [{ kind: 'workday', key: 'myhcm.wd3/Betway' }, { kind: 'workday', key: 'myhcm.wd3/Betway_Africa' }] },
  // Added 19 Nov 2026 from the enterprise careers-site sweep (docs/agents/sources.md).
  { name: 'Flutter International (PokerStars, Betfair, Sisal, Snai)', slug: 'flutter-international', domain: 'flutter.com', segment: 'operator', hubs: ['Italy', 'Malta', 'Bulgaria'], sources: [{ kind: 'workday', key: 'flutterbe.wd3/FlutterInt_External' }] },
  { name: 'Lottomatica', slug: 'lottomatica', domain: 'lottomaticagroup.com', segment: 'operator', hubs: ['Italy'], sources: [{ kind: 'workday', key: 'lottomaticagroup.wd103/LottomaticaCareers' }] },
  { name: 'Fortuna Entertainment Group', slug: 'fortuna', domain: 'feg.eu', segment: 'operator', hubs: ['Czechia', 'Poland', 'Slovakia'], sources: [{ kind: 'successfactors', key: 'jobs.feg.eu' }] },
  { name: 'Light & Wonder', slug: 'light-and-wonder', domain: 'lnw.com', segment: 'supplier', hubs: ['UK', 'Bulgaria', 'Greece', 'Sweden'], sources: [{ kind: 'workday', key: 'lnw.wd5/LightWonderExternalCareers' }] },
  { name: 'IGT', slug: 'igt', domain: 'igt.com', segment: 'supplier', hubs: ['Poland', 'Serbia', 'Romania'], sources: [{ kind: 'successfactors', key: 'jobs.igt.com' }] },
  { name: 'Amusnet', slug: 'amusnet', domain: 'amusnet.com', segment: 'supplier', hubs: ['Bulgaria'], sources: [{ kind: 'successfactors', key: 'jobs.amusnet.com' }] },
  // Added 19 Nov 2026 from the small-ATS sweep (docs/agents/sources.md).
  { name: 'Allwyn (group)', slug: 'allwyn-group', domain: 'allwyn.com', segment: 'operator', hubs: ['Czechia', 'UK', 'Austria'], sources: [{ kind: 'recruitis', key: 'allwyn' }] },
  { name: 'Kwiff', slug: 'kwiff', domain: 'kwiff.com', segment: 'operator', hubs: ['UK', 'Malta'], sources: [{ kind: 'factorial', key: 'kwiff' }] },
  { name: 'ELK Studios', slug: 'elk-studios', domain: 'elk-studios.com', segment: 'supplier', hubs: ['Sweden'], sources: [{ kind: 'talentadore', key: 'rR1TqSR' }] },
  { name: 'Zitro', slug: 'zitro', domain: 'zitrogames.com', segment: 'supplier', hubs: ['Spain'], sources: [{ kind: 'workday', key: 'zitrogames.wd103/ZITRO' }] },
  { name: 'Truevo', slug: 'truevo', domain: 'truevo.com', segment: 'payments', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'truevo' }] },
  // Operators: Americas and Australia
  { name: 'DraftKings', slug: 'draftkings', domain: 'draftkings.com', segment: 'operator', hubs: ['North America'], sources: [{ kind: 'workday', key: 'draftkings.wd1/DraftKings' }] },
  { name: 'Fanatics Betting & Gaming', slug: 'fanatics-betting-gaming', domain: 'fanatics.com', segment: 'operator', hubs: ['North America', 'UK'], sources: [{ kind: 'greenhouse', key: 'fanaticsfbg' }] },
  { name: 'Easygo (Stake)', slug: 'easygo', domain: 'easygo.io', segment: 'operator', hubs: ['Australia', 'North America'], sources: [{ kind: 'greenhouse', key: 'easygo' }] },
  { name: 'VGW', slug: 'vgw', domain: 'vgw.co', segment: 'operator', hubs: ['UK', 'Australia'], sources: [{ kind: 'greenhouse', key: 'vgw' }] },
  { name: 'FanDuel', slug: 'fanduel', domain: 'fanduel.com', segment: 'operator', hubs: ['North America'], sources: [{ kind: 'greenhouse', key: 'fanduel' }] },
  { name: 'Hard Rock Digital', slug: 'hard-rock-digital', domain: 'hardrock.bet', segment: 'operator', hubs: ['North America'], sources: [{ kind: 'recruitee', key: 'hardrockdigital' }] },
  // Suppliers
  { name: 'Relax Gaming', slug: 'relax-gaming', domain: 'relax-gaming.com', segment: 'supplier', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'teamtailor', key: 'careers.relax-gaming.com' }] },
  { name: 'Hacksaw Gaming', slug: 'hacksaw-gaming', domain: 'hacksawgaming.com', segment: 'supplier', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'bamboohr', key: 'hacksawstudios' }, { kind: 'bamboohr', key: 'hacksawoperations' }] },
  { name: 'Altenar', slug: 'altenar', domain: 'altenar.com', segment: 'supplier', hubs: ['Malta'], sources: [{ kind: 'bamboohr', key: 'altenar' }] },
  { name: 'GR8 Tech', slug: 'gr8-tech', domain: 'gr8.tech', segment: 'supplier', hubs: ['Europe'], sources: [{ kind: 'ashby', key: 'gr8-tech' }] },
  { name: 'Delasport', slug: 'delasport', domain: 'delasport.com', segment: 'supplier', hubs: ['Malta', 'Bulgaria'], sources: [{ kind: 'teamtailor', key: 'delasport' }] },
  { name: 'OpenBet', slug: 'openbet', domain: 'openbet.com', segment: 'supplier', hubs: ['UK', 'Greece'], sources: [{ kind: 'workable', key: 'openbet-1' }] },
  { name: 'Amelco', slug: 'amelco', domain: 'amelco.co.uk', segment: 'supplier', hubs: ['UK', 'Poland'], sources: [{ kind: 'smartrecruiters', key: 'amelcouk' }] },
  { name: 'Ezugi', slug: 'ezugi', domain: 'ezugi.com', segment: 'supplier', hubs: ['Europe'], sources: [{ kind: 'teamtailor', key: 'ezugi' }] },
  { name: 'BetGames', slug: 'betgames', domain: 'betgames.tv', segment: 'supplier', hubs: ['Lithuania'], sources: [{ kind: 'bamboohr', key: 'betgames' }] },
  { name: 'Vivo Gaming', slug: 'vivo-gaming', domain: 'vivogaming.com', segment: 'supplier', hubs: ['Costa Rica'], sources: [{ kind: 'bamboohr', key: 'vivogaming' }] },
  { name: 'Kalamba Games', slug: 'kalamba-games', domain: 'kalambagames.com', segment: 'supplier', hubs: ['Poland'], sources: [{ kind: 'bamboohr', key: 'kalambagames' }] },
  { name: 'Gaming Corps', slug: 'gaming-corps', segment: 'supplier', hubs: ['UK', 'Germany'], sources: [{ kind: 'bamboohr', key: 'gamingcorps' }] },
  { name: 'RubyPlay', slug: 'rubyplay', domain: 'rubyplay.com', segment: 'supplier', hubs: ['Europe'], sources: [{ kind: 'pinpoint', key: 'rubyplay' }] },
  { name: 'Slotegrator', slug: 'slotegrator', domain: 'slotegrator.pro', segment: 'supplier', hubs: ['Czechia'], sources: [{ kind: 'smartrecruiters', key: 'slotegrator' }] },
  { name: 'GAN', slug: 'gan', domain: 'gan.com', segment: 'supplier', hubs: ['UK', 'Bulgaria'], sources: [{ kind: 'teamtailor', key: 'gan' }] },
  { name: 'TXODDS', slug: 'txodds', domain: 'txodds.com', segment: 'supplier', hubs: ['Malta', 'Bulgaria'], sources: [{ kind: 'teamtailor', key: 'txodds' }] },
  { name: 'Swish Analytics', slug: 'swish-analytics', domain: 'swishanalytics.com', segment: 'supplier', hubs: ['North America'], sources: [{ kind: 'teamtailor', key: 'swishanalytics.na' }] },
  { name: 'Stats Perform', slug: 'stats-perform', domain: 'statsperform.com', segment: 'supplier', hubs: ['UK'], sources: [{ kind: 'teamtailor', key: 'statsperform' }] },
  { name: 'Yggdrasil', slug: 'yggdrasil', domain: 'yggdrasilgaming.com', segment: 'supplier', hubs: ['Malta', 'Poland'], sources: [{ kind: 'smartrecruiters', key: 'YggdrasilSandbox' }] },
  { name: 'Evoplay', slug: 'evoplay', domain: 'evoplay.games', segment: 'supplier', hubs: ['Ukraine', 'Cyprus', 'Poland'], sources: [{ kind: 'greenhouse', key: 'evoplaygames' }] },
  { name: 'Tom Horn Gaming', slug: 'tom-horn-gaming', domain: 'tomhorngaming.com', segment: 'supplier', hubs: ['Malta', 'Czechia'], sources: [{ kind: 'teamtailor', key: 'tomhorngaming' }] },
  { name: '3 Oaks Gaming', slug: '3-oaks-gaming', domain: '3oaks.com', segment: 'supplier', hubs: ['Malta', 'Cyprus'], sources: [{ kind: 'workable', key: '3-oaks-gaming' }] },
  { name: 'Aristocrat', slug: 'aristocrat', domain: 'aristocrat.com', segment: 'supplier', hubs: ['Australia', 'North America', 'UK'], sources: [{ kind: 'workday', key: 'aristocrat.wd3/AristocratExternalCareersSite' }] },
  { name: 'Bragg Gaming (incl. Oryx)', slug: 'bragg-gaming', domain: 'bragg.games', segment: 'supplier', hubs: ['Slovenia', 'Canada'], sources: [{ kind: 'workday', key: 'bragggaming.wd107/External' }] },
  // Platforms and affiliates
  { name: 'Medier', slug: 'medier', domain: 'medieragency.com', segment: 'affiliate', hubs: ['Spain', 'Malta'], sources: [{ kind: 'greenhouse', key: 'medier' }] },
  { name: 'Gaming Innovation Group', slug: 'gig', domain: 'gig.com', segment: 'platform', hubs: ['Malta'], sources: [{ kind: 'pinpoint', key: 'gig' }] },
  { name: 'Catena Media', slug: 'catena-media', segment: 'affiliate', hubs: ['Malta', 'North America'], sources: [{ kind: 'bamboohr', key: 'catenamedia' }] },
  { name: 'Raketech', slug: 'raketech', domain: 'raketech.com', segment: 'affiliate', hubs: ['Malta', 'Sweden'], sources: [{ kind: 'recruitee', key: 'raketech' }] },
  { name: 'ClickOut Media', slug: 'clickout-media', domain: 'clickoutmedia.com', segment: 'affiliate', hubs: ['Malta', 'UK'], sources: [{ kind: 'teamtailor', key: 'clickoutmedia' }] },
  // Payments, KYC and safer gambling
  { name: 'Trustly', slug: 'trustly', domain: 'trustly.com', segment: 'payments', hubs: ['Sweden', 'Malta'], sources: [{ kind: 'ashby', key: 'trustly' }] },
  { name: 'Brite Payments', slug: 'brite', domain: 'britepayments.com', segment: 'payments', hubs: ['Sweden'], sources: [{ kind: 'teamtailor', key: 'brite' }] },
  { name: 'OpenPayd', slug: 'openpayd', domain: 'openpayd.com', segment: 'payments', hubs: ['Malta', 'UK', 'Bulgaria'], sources: [{ kind: 'lever', key: 'OpenPayd' }] },
  { name: 'MiFinity', slug: 'mifinity', domain: 'mifinity.com', segment: 'payments', hubs: ['Malta', 'Ireland'], sources: [{ kind: 'bamboohr', key: 'mifinity' }] },
  { name: 'CoinsPaid', slug: 'coinspaid', domain: 'coinspaid.com', segment: 'payments', hubs: ['Europe'], sources: [{ kind: 'lever', key: 'eu:coinspaid' }] },
  { name: 'Praxis Tech', slug: 'praxis-tech', domain: 'praxis.tech', segment: 'payments', hubs: ['Europe'], sources: [{ kind: 'bamboohr', key: 'praxistech' }] },
  { name: 'Signicat', slug: 'signicat', domain: 'signicat.com', segment: 'other', hubs: ['Norway'], sources: [{ kind: 'teamtailor', key: 'signicat' }] },
  { name: 'Sumsub', slug: 'sumsub', domain: 'sumsub.com', segment: 'other', hubs: ['Europe'], sources: [{ kind: 'teamtailor', key: 'sumsub' }] },
  { name: 'SEON', slug: 'seon', domain: 'seon.io', segment: 'other', hubs: ['Hungary'], sources: [{ kind: 'ashby', key: 'seon' }] },
  { name: 'Kindbridge', slug: 'kindbridge', domain: 'kindbridge.com', segment: 'other', hubs: ['North America'], sources: [{ kind: 'greenhouse', key: 'kindbridgecorporation' }] },
  // Found 19 Nov 2026 through the apply links on bigbetjobs.com (see docs/agents/sources.md).
  { name: 'Digitain', slug: 'digitain', domain: 'digitain.com', segment: 'platform', hubs: ['Armenia', 'Spain', 'Romania'], sources: [{ kind: 'bamboohr', key: 'digitainsoftware' }] },
  { name: 'Sporty Group', slug: 'sporty-group', domain: 'sportygroup.com', segment: 'operator', hubs: ['Europe', 'Spain'], sources: [{ kind: 'greenhouse', key: 'sportygroup' }] },
  { name: 'Midnite', slug: 'midnite', domain: 'midnite.com', segment: 'operator', hubs: ['UK', 'Gibraltar'], sources: [{ kind: 'ashby', key: 'midnite' }] },
  { name: 'Green Tomato Media', slug: 'green-tomato-media', domain: 'greentomatomedia.com', segment: 'affiliate', hubs: ['France', 'Serbia'], sources: [{ kind: 'bamboohr', key: 'greentomatomedialimited' }] },
  { name: 'BV Group', slug: 'bv-group', segment: 'operator', hubs: ['Gibraltar', 'UK'], sources: [{ kind: 'hibob', key: 'bvgroup' }] },
  { name: 'Spotlight Sports Group', slug: 'spotlight-sports-group', domain: 'spotlightsportsgroup.com', segment: 'supplier', hubs: ['UK'], sources: [{ kind: 'workable', key: 'spotlightsportsgroup' }] },
  { name: 'Campeón Gaming', slug: 'campeon-gaming', domain: 'campeongaming.com', segment: 'platform', hubs: ['Greece', 'Cyprus'], sources: [{ kind: 'workable', key: 'campeon-gaming' }] },
  // Second bigbetjobs.com gap check, 20 Nov 2026. Revpanda (BambooHR `revpanda`) left out: its feed gives no location.
  { name: 'Boosta', slug: 'boosta', domain: 'boosta.biz', segment: 'affiliate', hubs: ['Ukraine', 'Poland'], sources: [{ kind: 'greenhouse', key: 'boosta' }] },
  { name: 'Legend', slug: 'legend', segment: 'affiliate', hubs: ['Slovakia', 'UK', 'Malta'], sources: [{ kind: 'lever', key: 'Legend' }] },
  { name: 'BrainRocket', slug: 'brainrocket', domain: 'brainrocket.com', segment: 'platform', hubs: ['Cyprus', 'Poland'], sources: [{ kind: 'greenhouse', key: 'brainrocketltd' }] },
  { name: 'Traffic Label', slug: 'traffic-label', domain: 'trafficlabel.com', segment: 'affiliate', hubs: ['Czechia'], sources: [{ kind: 'teamtailor', key: 'jobs.trafficlabel.com' }] },
  { name: 'North Star Network', slug: 'north-star-network', domain: 'northstarnetwork.com', segment: 'affiliate', hubs: ['North America', 'France'], sources: [{ kind: 'teamtailor', key: 'northstarnetwork-1711439398' }] },
  { name: 'BETER', slug: 'beter', domain: 'beter.co', segment: 'supplier', hubs: ['Ukraine', 'Serbia', 'Bulgaria'], sources: [{ kind: 'breezy', key: 'beter' }] },
  { name: 'Playnetic', slug: 'playnetic', domain: 'playnetic.com', segment: 'supplier', hubs: ['Malta', 'Cyprus', 'Poland'], sources: [{ kind: 'teamtailor', key: 'careers.playnetic.com' }] },
  { name: 'Legendz', slug: 'legendz', segment: 'operator', hubs: ['Malta', 'Spain'], sources: [{ kind: 'teamtailor', key: 'legendz' }] },
  { name: 'Enjoy Gaming', slug: 'enjoy-gaming', domain: 'enjoygaming.com', segment: 'supplier', hubs: ['Slovakia'], sources: [{ kind: 'recruitee', key: 'enjoygaming' }] },
  { name: 'Patrianna', slug: 'patrianna', domain: 'patrianna.com', segment: 'platform', hubs: ['Gibraltar', 'Malta', 'Ukraine', 'Poland'], sources: [{ kind: 'ashby', key: 'patrianna' }] },
  { name: 'B2Spin', slug: 'b2spin', domain: 'b2spin.com', segment: 'operator', hubs: ['Malta', 'Bulgaria', 'Ukraine'], sources: [{ kind: 'ashby', key: 'b2spin' }] },
  { name: 'ARB Interactive', slug: 'arb-interactive', domain: 'arb-interactive.com', segment: 'operator', hubs: ['North America', 'Spain'], sources: [{ kind: 'ashby', key: 'arb-interactive' }] },
  { name: 'Sisu Group', slug: 'sisu-group', domain: 'sisugroup.com', segment: 'operator', hubs: ['Estonia', 'Spain'], sources: [{ kind: 'teamtailor', key: 'sisugroup' }] },
  { name: 'Longshot Systems', slug: 'longshot-systems', domain: 'longshotsystems.co.uk', segment: 'supplier', hubs: ['UK'], sources: [{ kind: 'workable', key: 'longshot-systems-ltd' }] },
  { name: 'Alea', slug: 'alea', domain: 'alea.com', segment: 'platform', hubs: ['Spain', 'Malta', 'Netherlands'], sources: [{ kind: 'teamtailor', key: 'alea' }] },
  { name: 'Thrill Labs', slug: 'thrill-labs', domain: 'thrill.com', segment: 'operator', hubs: ['Estonia', 'Europe'], sources: [{ kind: 'ashby', key: 'thrill-labs' }] },
  { name: 'Bede Gaming', slug: 'bede-gaming', domain: 'bedegaming.com', segment: 'platform', hubs: ['UK'], sources: [{ kind: 'pinpoint', key: 'bedegaming' }] },
  { name: 'Games Global', slug: 'games-global', domain: 'gamesglobal.com', segment: 'supplier', hubs: ['Isle of Man', 'South Africa'], sources: [{ kind: 'hibob', key: 'gamesglobal' }] },
  { name: 'MuchBetter', slug: 'muchbetter', domain: 'muchbetter.com', segment: 'payments', hubs: ['UK'], sources: [{ kind: 'hibob', key: 'muchbetter' }] },
  { name: 'PayRetailers', slug: 'payretailers', domain: 'payretailers.com', segment: 'payments', hubs: ['Spain', 'Bulgaria'], sources: [{ kind: 'hibob', key: 'payretailers' }] },
];

/**
 * Employers removed when the site became Europe-only (18 Nov 2026): every
 * open role was in the Americas or Australia. Their sources are switched off
 * on boot; their jobs stay in the archive.
 */
/**
 * Boards that turned out to belong to an unrelated company with the same short
 * name. They are switched off on boot, so their jobs leave the site but stay in
 * the archive. Check job titles before adding a board (docs/agents/sources.md).
 */
export const WRONG_SOURCES: { kind: string; key: string; why: string }[] = [
  { kind: 'ashby', key: 'kindred', why: 'Kindred, a US home-swapping startup, not Kindred Group (Unibet)' },
  { kind: 'bamboohr', key: 'growthleads', why: 'board closed: redirects to bamboohr.com since 23 Nov 2026' },
  { kind: 'greenhouse', key: 'kaizengaming', why: 'moved to HiBob; board empty since 26 Nov 2026, 404 since 28 Dec' },
  { kind: 'greenhouse', key: 'stoiximan', why: 'moved to Workable; board 404 since 28 Dec 2026' },
  { kind: 'greenhouse', key: 'growetalents', why: 'board closed on 25 Nov 2026; jobs are only on growe.com, behind a Cloudflare bot check' },
  { kind: 'rippling', key: 'whitehatgaming', why: 'behind a Cloudflare bot check since 18 Dec 2026; one US-only job on 31 Dec' },
];

export const RETIRED_SLUGS: string[] = [
  // Teamtailor `norsktippingas` is an unused template board (Swedish sample jobs from Aug 2020).
  'norsk-tipping',
  'penn-interactive',
  'kalshi',
  'novig',
  'polymarket',
  'prizepicks',
  'onyx-odds',
  'underdog',
  'betr',
  'prophetx',
  'sleeper',
  'jackpot-com',
  'dabble',
  'caliente',
  'betwarrior',
  'geocomply',
];
