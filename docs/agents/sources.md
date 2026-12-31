# Sources: what's covered and what's next

The seed list is `src/watchlist/watchlist.ts`. This page records what the
18 Nov 2026 sweep found that is *not* in it yet, so the next agent doesn't
repeat it.

## Fintech and crypto, for compliance jobs only (31 Dec 2026)

~125 fintech, payments and crypto names were probed on Greenhouse, Lever,
Ashby, SmartRecruiters, Recruitee, Teamtailor and Personio. The 46 with an open
compliance role in Europe are in the watchlist (segments `fintech`, `crypto`);
Trustly and OpenPayd already were, as iGaming payment providers. Boards that
work but had no such role that day: Bitpanda, Bitvavo, ClearBank, Circle,
Chainalysis, ComplyAdvantage, Elliptic, Fireblocks, Freetrade, Funding Circle,
FXPro, Moneybox, myPOS, Northmill, OakNorth, Paddle, Payoneer, PPRO, Sumsub,
Thunes, Trade Republic, TrueLayer, XM, Younited. No board found by slug:
Revolut, Klarna, Starling, eToro, Bitstamp, Nexo.
Wrong boards: Ashby `lunar` (US health), Ashby `swan` (US defence).

## How new boards were found

- Slug probe: ~1,000 guesses (company names and variants) against every
  supported ATS API. Hits were then checked by reading job titles, because
  short slugs often belong to unrelated companies.
- Careers pages: ~200 employer sites opened in headless Chrome, recording any
  ATS host the page links to or loads.

Traps found on the way:
- Workable answers *any* slug with a stub account (0 jobs), and rate-limits
  (429) after a few dozen calls.
- Pinpoint answers an unknown subdomain with its demo board ("Head of DEI…").
- BambooHR and Greenhouse slugs collide with unrelated firms (`pinnacle` is a
  NZ medical practice, `spin` a Mexican fintech, `apex`/`praxis` not gaming).
- Ashby `kindred` is Kindred, a US home-swapping startup, not Kindred Group
  (Unibet): it was in the seed list until 19 Nov 2026 and showed a "Public
  Policy Lead" as an iGaming job. Wrong boards go in `WRONG_SOURCES` in
  `watchlist.ts`, which switches them off on boot.
- Teamtailor keys can be a custom career domain (`careers.relax-gaming.com`)
  or a regional account (`swishanalytics.na`); see `teamtailorHost()`.

## Employers on ATS we don't support yet

| Employer | ATS | Board |
| --- | --- | --- |
| ELK Studios | Talentadore | ats.talentadore.com |
| Betby | Sage HR | talent.sage.hr |
| Allwyn (group) | Recruitis | allwyn.jobs.recruitis.io |
| White Hat Gaming | Rippling | behind a bot check since 18 Dec 2026, see "Source review" |
| Zimpler | Jobylon | careers.zimpler.com |
| Xtremepush | Personio (.com) | xtremepush.jobs.personio.com (feed empty on 18 Nov) |
| Allwyn North America, betPawa | Workable | allwynnorthamerica (1 US job), betpawa (0 jobs on 19 Nov): not added, Europe-only site / empty |

Now supported (19 Nov 2026): Pragmatic Play (Jobvite `pragmaticplay`, HTML list,
no dates), evoke/888 (Comeet `E2.001/<token>`, token read off jobs.888.com),
Paysafe (HiBob `paysafe`, needs a `companyidentifier` header). AstroPay (HiBob,
only Argentina/Uruguay roles) and PayRetailers (HiBob, 0 jobs) were left out.
Rank Group is on Dayforce (`rankgroup/CANDIDATEPORTAL`): the search API answers
403 without the cookie and `x-csrf-token` from `GET /api/auth/csrf`, so the
adapter uses the fetcher's cookie jar (`FetchInit.jar`, direct fetcher only).
187 jobs on 19 Nov, mostly Mecca/Grosvenor venue staff; Mauritius and South
Africa roles are collected but hidden by the Europe-only filter.

## Blocks and what gets past them (tested 18 Nov 2026)

- **Workday** (`workday` adapter): the job API works with a plain POST and our
  own user agent. One tenant answered 403 for a while after a burst of
  requests, then 200 again without cookies: it was throttling, not a block.
- **Workable**: rate-limits by source IP (429). Plain client 429, impit
  alone 429, impit through WARP 200. That's why `workable` is `proxied`.
- **Careers pages behind Cloudflare** (for future page scrapers): impit's
  Chrome fingerprint gets past the challenge on careers.draftkings.com,
  coinspaid.com and lottomatica.com, with or without WARP. It didn't on
  videoslots.com, underdogfantasy.com, spinomenal.com or betmgm.com (those
  need a real browser), and superbet.com's 451 is geo-blocking.
- impit's `fetch` wants header tuples and a `Uint8Array` body; a `Headers`
  object or a string body throws a napi error.

Greenhouse EU boards (job-boards.eu.greenhouse.io) are served by the normal
US API; Lever EU boards need the "eu:" key prefix.

## Checked, no public feed found

Careers page is the company's own CMS or behind bot protection (403/451).
(Several of these turned out to have a feed behind the page: see "Enterprise
careers sites" below, which supersedes this list.)
DraftKings, BetMGM, Caesars, Superbet, Betano/Kaizen (has Greenhouse
already), Flutter/Sky Betting (Phenom-style site), Entain brands, Super Group
/ Betway, evoke/888, William Hill, Betfred, Allwyn, IGT, Light & Wonder,
Aristocrat, Novomatic/Greentube, Play'n GO, Yggdrasil, Nolimit City, ELK,
Thunderkick, Quickspin, Games Global, Stakelogic, Wazdan, Endorphina,
Spribe, Amusnet, BetConstruct, Digitain, Lottomatica, Sisal, Codere,
Fortuna, Tipsport, Mozzart, Meridianbet, Parimatch, GGPoker, crypto casinos
(Roobet, BC.Game, Cloudbet, Thunderpick, Yolo).

Gaming1 and Prime Entertainment also have employer-hosted EU jobs pages, but
their current custom pages do not expose a feed through a supported ATS adapter.

Prime Entertainment now has a direct page adapter (`prime_entertainment`): its
own server-rendered `/jobs` page contains article cards with role slugs,
locations, departments and work types. The page only exposes relative posted
labels, so `postedAt` stays null. Its source is checked through
`https://primeentgroup.com/jobs`.

Eeze was added on 24 Nov 2026 after confirming its employer careers page is
Teamtailor and `https://careers.eeze.com/jobs.rss` returns the public feed (7
Malta roles checked). Use the custom Teamtailor host as the key.

Booming Games was added on 24 Nov 2026: its own careers page links to Personio,
and `booming-games.jobs.personio.de/xml` returned two listed roles in Gibraltar
(also Spain) and Malta. Both feed `createdAt` dates were from 2025 despite still
appearing on the company's current openings page, so treat them as potentially
stale and let the normal job-age rules apply.

FUNNZ was added on 24 Nov 2026: its own careers page confirms Malta and Spain
offices, and `https://careers.funnz.io/jobs.rss` returned the current Nordic
Customer Service Specialist role in Malta. Use the custom Teamtailor host.

GlobalBet was added on 24 Nov 2026: its own careers page links to BambooHR
`mediastream`. The public listing returned four roles, including remote jobs
and an on-site Sports Betting Trader in Mostar.

NEXT.io was added on 24 Nov 2026: its official careers page links to BambooHR
`igamingidol`; the live board returned six roles spanning Malta, UK and remote.
Andaria was also added: its official careers page embeds BambooHR `andaria`,
which returned nine roles including Outbound Sales Manager, Gaming. The board
also contains two generic `Open Vacancy` postings.

`stake` on Breezy is not Stake.com; Stake's parent Easygo is on Greenhouse.
tombola, Coolbet and Tom Horn have valid Teamtailor boards with 0 jobs today.

## Follow-up checked 19 Nov 2026

Added these supported feeds after confirming the employer's own careers page
links to the ATS and checking the API and role locations:

| Employer | ATS key | EU postings checked |
| --- | --- | --- |
| Platin Gaming | SmartRecruiters `PlatinGaming` | 1 in Malta |
| bet365 | SmartRecruiters `Bet3651` | Malta, Bulgaria and UK roles |
| JOI Gaming | BambooHR `joigaming` | 6 in Malta |
| Rhino Entertainment | Workable `rhino-entertainment` | Malta roles |
| WPT Global | Workable `wpt-global` | Malta, Spain, Poland, Portugal and UK roles |
| Game Lounge | BambooHR `gamelounge` | 2 in Malta |
| BetStarters | BambooHR `betstarters` | Malta open application (2 other roles are in Peru) |
| Stakemate | Workable `stakemate` | 2 in Malta |
| Bally’s Intralot | Recruitee `ballysintralotsa` | Greece, Malta and UK roles (43 postings total) |
| Nordplay Group | Teamtailor `careers.nordplay.com` | 9 across Malta and Sweden |
| Finnplay | Teamtailor `finnplay` | 4 across Finland and Estonia |
| SkillOnNet | Teamtailor `skillonnet-1744715103` | 45 total; EU roles in Cyprus, Greece, Portugal and Spain |

Retired Norsk Tipping: its Teamtailor `norsktippingas` board is an unused
template ("Eksempel", "Generellt jobb", Swedish sample titles, all Aug 2020).
Its real jobs are elsewhere; not found yet.

Neo Group's Workable `neo-gg` board is live but mixes iGaming roles with
general-design, construction and other non-gambling jobs; left out pending a
reliable way to filter it. Rush Entertainment's Workable board did not return
valid widget JSON when checked.

Not added (gaming-adjacent but mostly other industries): Jumio, Veriff,
IDnow, Trulioo, SumUp, MoonPay, Fanatics Inc. (commerce), Boyd Gaming
(land-based casinos, ~770 jobs on SmartRecruiters `boydgaming`).

## Third pass, 19 Nov 2026

Three research agents (operators/affiliates, B2B suppliers, payments/adjacent)
probed ~1,200 more names and ~650 employer domains. Added: GRID Esports
(Recruitee `grid`, 4 jobs, Poland), NetRefer (BambooHR `hrnetrefer`, only a
speculative application), Next Lotto (Teamtailor `nextlottogmbh`, 6 jobs,
Germany), iGaming.com / Nexern (Personio `igaming`, 2 jobs, Berlin), Ecommpay
(Teamtailor `ecommpay`, Riga/Cyprus/UK).

Left out on purpose:
- Oddin.gg (Lever `oddin`, 35 jobs): about half are esports *players* in
  Prague, Ostrava, São Paulo and Lima, not iGaming work. Add if the pipeline
  can filter by team ("Players").
- Groupe Barrière (SmartRecruiters `barriere`, 286 jobs): French hotel and
  land-casino floor staff. Jumbo Interactive (Teamtailor
  `careers.jumbointeractive.com`): UK door-to-door lottery canvassers.
  Payabl (Workable `payabl`, 67 jobs) and Unlimint (Lever `unlimit`): generic
  payments.
- Not usable: Spin City and Pro Gaming (Recruitee API 404), Yggdrasil BambooHR
  (one "Test Role"), Games Global Recruitee (404), Bede Gaming Pinpoint (0 jobs),
  Camelot Lottery Solutions Workable (0 jobs).
- Unsupported ATS: Kwiff (Factorial HR), BetMakers (Rippling), RAW Group
  (Personio `.com`, `/xml` answers 429 to scripts), LSports (Comeet, but the
  page ships a placeholder token). Premier Lotteries Ireland is on Personio,
  unconfirmed.
- Personio and Recruitee answered 429 during the sweeps, so some misses on those
  two may be false negatives. Operators and affiliates look saturated: one new
  board from ~3,900 probes.

## Added 19 Nov 2026 (second pass)

| Employer | ATS key | Checked |
| --- | --- | --- |
| Enteractive | Teamtailor `enteractive` | 9 jobs, Malta HQ |
| Gamingtec | BambooHR `gamingtec` | 10 jobs: Limassol, Yerevan, some with no location |
| QuinnBet | BambooHR `quinnbet` | 4 jobs: Gibraltar, Ireland (site is 403 to bots; logo skipped) |
| Allwyn Lottery Solutions | Workable `allwynls` | 2 UK jobs |
| Logifuture | Workable `logifuture` | 5 jobs, mostly Romania |

A further ~450 slug guesses (Malta/UK/Nordic/DACH operators, suppliers, KYC,
affiliates) across Greenhouse, Ashby, Lever, SmartRecruiters, Recruitee,
Teamtailor, Personio and BambooHR found nothing else. Slug guessing is now
exhausted for well-known names; the remaining big gaps are the unsupported
ATS in the table above (a Jobvite, Comeet, HiBob or Dayforce adapter would add
Pragmatic Play, 888/evoke, Rank, Paysafe, AstroPay, PayRetailers).

## Enterprise careers sites (19 Nov 2026)

The big employers' own careers pages front enterprise systems; most answer
plain requests.

Added:
- **Workday:** Flutter International `flutterbe.wd3/FlutterInt_External`
  (PokerStars, Betfair Intl, Sisal/Snai Italy, Adjarabet), Light & Wonder
  `lnw.wd5/LightWonderExternalCareers`, Lottomatica
  `lottomaticagroup.wd103/LottomaticaCareers`.
- **SuccessFactors** (`successfactors` adapter, key = career-site host):
  IGT `jobs.igt.com`, Fortuna Entertainment Group `jobs.feg.eu`, Amusnet
  `jobs.amusnet.com`. The adapter reads the server-rendered
  `/search/?q=&startrow=N` page, because the JSON API needs the page's token.
  The page comes in two layouts, table rows (with a date) and tiles (no date).
  Which one you get depends on the site and the user agent: check with ours.

Left out, with notes for the next agent:
- Brightstar Lottery (ex-IGT lottery), SuccessFactors
  `careers.brightstarlottery.com`: its tiles carry no location, only the job
  URL (`/job/<city>-<title>-<postcode>/`), with US cities and no country.
  About 25 EU roles (Warsaw, Rome, Prague). It needs the location from each
  job page.
- William Hill (evoke), Avature `amswh.avature.net`: about 50 UK roles, many
  of them betting shops. List at `/careers/SearchJobs/?jobRecordsPerPage=50&jobOffset=N`
  (HTML), RSS at `/careers/SearchJobs/feed/` (no location). macOS curl
  fails the TLS handshake but Node fetch works.
- Betfred, Talos360: one POST to
  `api-careers-sites.talos360.com/api/careerssite/vacancies/search` with
  `careersSiteObfuscatedId` `38ed147c-1c26-44e9-a4f9-b3fca4d8f7f2` returns
  all 57 jobs with descriptions. Nearly all are shop staff.
- Merkur Group (DE), its own page: 147 jobs as `data-` attributes, one GET.
  Mostly arcades and apprenticeships.
- Admiral Austria and Novomatic AG, onlyfy (`admiral.onlyfy.jobs`,
  `novomatic.onlyfy.jobs`, 10 per page), 47 jobs. Greentube, rexx (~14).
  Allwyn group, Recruitis (12, Prague).
- Super Group's DigiOutsource Workday `myhcm.wd3/digioutsource`: 78 jobs,
  76 of them in Cape Town.
- Games Global, iCIMS/Jibe `careers.gamesglobal.com/api/jobs`: 0 jobs on
  19 Nov. Play'n GO's Teamtailor domain `talenthub.playngo.com` returns 404.
  Parimatch's Greenhouse board is gone.
- OPAP, Sisal and Snaitech sit behind Akamai (403 for curl and headless
  Chrome). Sisal/Snai Italy roles appear on the Flutter International site.

Gotchas: Workday answers 422 for an unknown tenant and 404 for a wrong site
name. careers.flutteruki.com and careers.gamesglobal.com block headless
Chrome (Cloudflare) but answer curl. Flutter UK&I really has only about 4
jobs; it isn't broken.

## Small hiring systems (19 Nov 2026)

New adapters: **Recruitis** (key = subdomain; Allwyn group `allwyn`),
**Rippling** (board slug; White Hat Gaming `whitehatgaming`), **Talentadore**
(opaque board id from the employer's page, so it can't be guessed; ELK
Studios `rR1TqSR`), **Factorial** (subdomain, HTML page; Kwiff `kwiff`).
Also added on existing adapters: Zitro (Workday `zitrogames.wd103/ZITRO`) and
Truevo (BambooHR `truevo`; the city is empty but `atsLocation` has the country).

Left out:
- BetMakers on Rippling (`betmakers`): 1 of 5 jobs is in Europe.
- Personio `.com` serves the same `/xml` as `.de`. Some accounts switch the XML
  off (Xtremepush, Premier Lotteries Ireland: 404), but the careers page's
  `/search.json` still lists jobs, with no dates. Worth a fallback if
  Xtremepush (a CRM vendor, 6 Dublin jobs) is wanted.
- Jobylon: Zimpler has 0 jobs. Sage HR (Betby) is behind Cloudflare to curl
  and headless Chrome; Betby's own page has 12 positions in `__NEXT_DATA__`
  with no locations. Teamio (Allwyn Česko/Sazka on jobs.cz) needs an API key.
- Merkur Group on Softgarden (`merkurgroup`, ~158 jobs; `gauselmann` has the
  same roles under other ids): mostly arcade staff and apprenticeships.
  AvatarUX on Zoho Recruit (`avatarux.zohorecruit.eu`, 2 Malta jobs).
- Empty today: HiBob `gamesglobal`, `spribe`, `muchbetter`, `xpoint`,
  `payretailers`. AstroPay's HiBob jobs are all in Latin America.

Traps:
- **HiBob `ballywulff` returns ads from "Elise.demo"**, HiBob's sample
  company. As with Pinpoint's demo board, getting jobs back doesn't prove the
  account is real.
- TalentLyft: every subdomain answers, so every probe looks like a hit.
- Slug collisions: Zoho `admiral`, `pinnacle`, `aspire`; Rippling `meridian`,
  `aspire`; Join `lnw`, `atg`, `cherry`; Personio `eeg`; JazzHR `matchbook`;
  Softgarden `merkur` (a newspaper). Zoho `scientificgames` is an India-only
  dev centre; `bayesesports` and `inbet` only have sample or test jobs.
- Jobvite and Dayforce probes (~560 guesses) found nothing new.

## Workday 429 and the Big Bet Jobs gap check (19 Nov 2026)

- **Workday answered Node's `fetch` with 429 from the Pi on every run** while
  curl from the same host got 200: it blocks by client fingerprint, not IP.
  Flutter International, Light & Wonder, Lottomatica, Aristocrat and Zitro
  never collected; older Workday boards only kept jobs from before. Workday
  now goes through impit's Chrome fingerprint without a proxy (`chrome: true`
  on the adapter and the description request; `makeChromeFetcher` in
  `src/collect/http.ts`). A source that keeps failing shows in the prod logs
  as `failed: HTTP 429` and `Stale for 7+ days, jobs hidden`.
- Employers bigbetjobs.com lists that we didn't, found through its apply links:
  added Digitain (BambooHR `digitainsoftware`), Sporty Group (Greenhouse
  `sportygroup`), Midnite (Ashby `midnite`), Green Tomato Media (BambooHR
  `greentomatomedialimited`), Growth Leads (BambooHR `growthleads`), BV Group
  (HiBob `bvgroup`), Spotlight Sports Group (Workable `spotlightsportsgroup`),
  Campeón Gaming (Workable `campeon-gaming`).
- Left out: Fairplay Sports Media (Workday `ogmgroup.wd3/FPM`, 11 jobs, mostly
  "Waterloo" and North America), Digi Outsource (76 of 78 in Cape Town),
  Pin-Up and Stars Partners (own pages), SoftConstruct (PeopleForce,
  `peopleforce.softconstruct.com`, unsupported), FDJ United/Kindred (own
  site `careers.fdjunited.com`), William Hill (Avature, see above).
- Second gap check (20 Nov 2026), comparing BBJ's company pages with ours:
  added Boosta (Greenhouse `boosta`, Ukraine), Legend (Lever `Legend`),
  Growe (Greenhouse `growetalents`), BrainRocket (Greenhouse
  `brainrocketltd`), Traffic Label (Teamtailor `jobs.trafficlabel.com`) and
  North Star Network (Teamtailor `northstarnetwork-1711439398`, mostly the
  Americas). Left out: Revpanda (BambooHR `revpanda`, 25 jobs, no location
  in the feed). BBJ's other gaps are US/Australia-only (PrizePicks, Penn,
  BetMGM, Bally's Interactive, Sportsbet) or own career pages with few jobs
  (Quantum, Immense, Mediacle, Skores, 10bet, Pinnacle). Name matching
  misses evoke (888) and Bally's Intralot: we have both.
- Growth Leads (24 Nov 2026): `growthleads.bamboohr.com` now redirects to
  bamboohr.com's home page (board closed or renamed), and growthleads.com has
  no careers page (`/careers` 404). Not on Greenhouse, Lever, Ashby, Workable,
  Recruitee, Personio or Teamtailor; SmartRecruiters `growthleads` is one
  stale 2021 Leicester ad. Switched off via `WRONG_SOURCES`. Re-check before
  re-adding them.

## Source review (31 Dec 2026)

Every enabled source was checked. Four boards were failing:

- **Kaizen Gaming** moved from Greenhouse to HiBob (`kaizengaming`). The old
  board sat empty from 26 Nov and only turned 404 on 28 Dec: an empty board can
  be an employer that moved, so check its careers page. HiBob dates every role
  from the move (19 Nov or later); a first collection therefore inherits
  `openSince` from the same role on the company's other boards.
- **Stoiximan** moved from Greenhouse to Workable (`stoiximan`). Its jobs are
  not on Kaizen's board.
- **Growe**: Greenhouse `growetalents` and `growe` are closed. Three jobs are
  listed on growe.com/career, but the site answers scripts with a Cloudflare
  challenge. Not found on any other supported system. Switched off.
- **White Hat Gaming**: `ats.rippling.com` (pages and `/api/v2/board`) has
  answered every script with a Cloudflare challenge since 18 Dec, for all
  boards. The one job left there on 31 Dec is US-only. Switched off.

No other employer uses the `rippling` adapter now. Rippling also has an API
without the challenge, `api.rippling.com/platform/api/ats/v1/board/<slug>/jobs`
(uuid, name, department, workLocation, url; no dates). It works for `betmakers`
but answers 404 "Job Board not found" for `whitehatgaming`, although that board
is live, so a 404 there does not prove a board is closed.

We do not try to get past a bot challenge ("Just a moment..."): leave the
employer out and note it here.

Alive but empty, so left on (feed and careers page both checked): Tom Horn
Gaming, Medier, ClickOut Media, VGW, Raketech, Vivo Gaming, Paf, Gaming Corps,
GRID Esports, Signicat (its careers page still links two closed jobs) and
tombola (feed only: the site blocks us).
