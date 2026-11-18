# Sources: what's covered and what's next

The seed list is `src/watchlist/watchlist.ts`. This page records what the
18 Nov 2026 sweep found that is *not* in it yet, so the next agent doesn't
repeat it.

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
- Teamtailor keys can be a custom career domain (`careers.relax-gaming.com`)
  or a regional account (`swishanalytics.na`); see `teamtailorHost()`.

## Employers on ATS we don't support yet

| Employer | ATS | Board |
| --- | --- | --- |
| DraftKings | Workday | draftkings.wd1.myworkdayjobs.com/DraftKings (~70) |
| Aristocrat | Workday | aristocrat.wd3.myworkdayjobs.com/AristocratExternalCareersSite (~200) |
| Betway / Super Group | Workday | myhcm.wd3.myworkdayjobs.com/Betway and /Betway_Africa |
| Flutter UK&I (Sky Bet, Paddy Power) | Workday | flutterbe.wd3.myworkdayjobs.com/FlutterUKI_External |
| Bragg Gaming (incl. Oryx) | Workday | bragggaming.wd107.myworkdayjobs.com/en-US/External |
| Pragmatic Play | Jobvite | jobs.jobvite.com/pragmaticplay |
| 888 / evoke | Comeet | comeet.co/jobs/E2.001 (via jobs.888.com) |
| Rank Group | Dayforce | jobs.dayforcehcm.com/en-GB/rankgroup/CANDIDATEPORTAL |
| ELK Studios | Talentadore | ats.talentadore.com |
| Betby | Sage HR | talent.sage.hr |
| Allwyn (group) | Recruitis | allwyn.jobs.recruitis.io |
| Paysafe | HiBob | paysafe.careers.hibob.com |
| AstroPay | HiBob | astropay.careers.hibob.com |
| PayRetailers | HiBob | payretailers.careers.hibob.com |
| White Hat Gaming | Rippling | ats.rippling.com/whitehatgaming |
| Zimpler | Jobylon | careers.zimpler.com |
| Xtremepush | Personio (.com) | xtremepush.jobs.personio.com (feed empty on 18 Nov) |
| Allwyn Lottery Solutions, Allwyn North America, betPawa, Logifuture | Workable | allwynls, allwynnorthamerica, betpawa, logifuture: seen in search results, not checked (Workable rate limit) |

Workday is the biggest gap (DraftKings, Aristocrat, Betway, Flutter). Its job
API (`POST /wday/cxs/<tenant>/<site>/jobs`) refused a plain Node fetch from
this machine; try it through an impersonating client and the WARP egress
sidecar (the setup in ../Bluebahar/backend `scraper-client.ts`). HiBob's job
API needs a session.

Workable: ~1,000 quick probes got the Mac mini's IP blocked by Cloudflare
(error 1015, 24 h Retry-After). ComeOn, OpenBet, Allwyn UK and 3 Oaks were
added from their careers-page links, without a live fetch.
Greenhouse EU boards (job-boards.eu.greenhouse.io) are served by the normal
US API; Lever EU boards need the "eu:" key prefix.

## Checked, no public feed found

Careers page is the company's own CMS or behind bot protection (403/451):
DraftKings, BetMGM, Caesars, bet365, Superbet, Betano/Kaizen (has Greenhouse
already), Flutter/Sky Betting (Phenom-style site), Entain brands, Super Group
/ Betway, evoke/888, William Hill, Betfred, Allwyn, IGT, Light & Wonder,
Aristocrat, Novomatic/Greentube, Play'n GO, Yggdrasil, Nolimit City, ELK,
Thunderkick, Quickspin, Games Global, Stakelogic, Wazdan, Endorphina,
Spribe, Amusnet, BetConstruct, Digitain, Lottomatica, Sisal, Codere,
Fortuna, Tipsport, Mozzart, Meridianbet, Parimatch, GGPoker, crypto casinos
(Roobet, BC.Game, Cloudbet, Thunderpick, Yolo).

`stake` on Breezy is not Stake.com; Stake's parent Easygo is on Greenhouse.
tombola, Coolbet and Tom Horn have valid Teamtailor boards with 0 jobs today.

Not added (gaming-adjacent but mostly other industries): Jumio, Veriff,
IDnow, Trulioo, SumUp, MoonPay, Fanatics Inc. (commerce), Boyd Gaming
(land-based casinos, ~770 jobs on SmartRecruiters `boydgaming`).
