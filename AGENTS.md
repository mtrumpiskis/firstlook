# firstlook

Public website listing every open job at iGaming employers ("Every new iGaming job, the moment it appears"). NestJS 12 monolith: hourly collectors, Postgres (TypeORM), the public site in `public/`, and an MCP server. Product plan and decisions: `~/Developer/side-business research/JOB-BOARD.md` and its backend canvas. Hosted on the founder's Raspberry Pi (arm64) with Docker Compose.

## Commands

- `make dev-db` then `npm run start:dev`: Postgres on :5434 plus the app with watch mode (copy `.env.example` to `.env` first). `make dev` runs both in Docker instead.
- `npm test` (Vitest, `*.spec.ts` next to sources), `npm run typecheck`, `npm run lint` (oxlint).
- `npm run migration:generate -- src/database/migrations/<Name>` after any entity change, review it, commit it. `npm run migration:run` / `migration:show` against the `.env` database.
- Prod on the Pi: `make up` (add `PROFILES=tunnel` for cloudflared), `make deploy`, `make logs`, `make psql`, `make db-backup`, `make db-restore FILE=...`. `make help` lists everything.

## Map of the code

- `src/collect/adapters/index.ts`: one pure `parse*` per hiring software (Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee, Personio XML, Teamtailor RSS, Workable, BambooHR, Pinpoint, Breezy, Workday, HiBob, Jobvite, Comeet, Dayforce) plus its URL and pagination. Fixtures in `adapters.spec.ts` are trimmed real responses. Workable is undocumented and rate-limits by IP, so it goes through `SCRAPER_PROXY_URL` (the WARP sidecar in prod, `src/collect/http.ts`).
- `src/watchlist/watchlist.ts`: seed companies and their feeds, upserted on boot. Companies added through the admin MCP live only in the database.
- `docs/agents/sources.md`: which employers are on ATS we do not support yet, and the traps found while hunting for boards. Read it before adding sources.
- `src/pipeline/`: `pipeline.service.ts` runs every enabled source (4 at a time) and writes snapshots, jobs, versions and events in one transaction per source. `diff.ts` (pure) decides created/changed/reopened/removed; `classify.ts` and `location.ts` (pure) map titles to families/levels and locations to regions. **The site is Europe-only:** non-European regions are collected but never shown; every public query filters with `shownSql()` from `location.ts` (also hides jobs of switched-off sources, open jobs no feed confirmed for `STALE_AFTER_DAYS`, and postings folded into another). Retired employers go in `RETIRED_SLUGS` in `watchlist.ts`. `scheduler.service.ts` seeds, reclassifies, then runs on `COLLECT_CRON` (hourly, Europe/Malta).
- `src/jobs/`: public API. `GET /api/jobs` (open to everyone, 48 a page; the sign-up token from `POST /api/signups` only hides sign-up prompts), `GET /api/summary` for pills and header counts. Cloudflare's `CF-IPCountry` (not stored) puts the visitor's country first in `/api/jobs` and drives the "Jobs in <country>" pill; never a hard filter. **Role age:** `jobs.openSince` is the earliest moment a role is known to be listed (employer's `postedAt` if earlier, carried over to reposts, never later than the truth); `jobAge`/`dateKind` in `jobs.logic.ts` drive the "90+ days old" / "Over a year old" flags, the `age` filter, and the card's "posted …" vs "first seen …" text. Roles a year or older get no JobPosting JSON-LD.
- `src/summaries/`: job descriptions and AI summaries. `description.ts` (pure) knows each hiring system's per-job description endpoint. `descriptions.service.ts` stores them in `job_descriptions`: fetched after each hourly run for open jobs that lack one (`DESCRIPTION_FETCH_PER_RUN`, Workable capped) and on first view. The summary service (`GET /api/jobs/:id/summary`) asks OpenAI (`SUMMARY_MODEL`, Responses API, strict JSON schema) and stores the result in `job_summaries`. Visitors are capped at `SUMMARY_MAX_PER_HOUR`; after each hourly run `SUMMARY_BACKFILL_PER_RUN` more are made for open jobs with a stored description (user-approved, ~$0.001 each). No `OPENAI_API_KEY` hides the section and skips the backfill.
- `src/site/`: server-rendered pages for search engines. `/jobs/<company>-<title>-<8 hex of id>` (JobPosting JSON-LD only when open and honestly fillable; closed jobs answer 410 noindex; wrong slugs 301), `/igaming-jobs` hub, `/igaming-jobs/<region|family>` and `/<family>/<region>` (indexed at 5+ jobs), `/companies/<slug>`, `/sitemap.xml`. `seo.ts` and `render.ts` are pure; every feed value is escaped there. New routes must also go in ServeStatic's `exclude` in `app.module.ts`.
- `src/logos/`: company logos. `GET /api/logos/:slug` fetches the icon from the company's `domain` on first request (`icon.ts`, pure: apple-touch-icon, then declared icons, then Google's favicon service; under 32px is rejected) and caches it in `company_logos` (refresh monthly, retry misses weekly). No domain or no logo: the page keeps the initials. Set domains in `watchlist.ts` or via `admin_add_source`.
- `src/contact/`: `POST /api/contact` (contact form, `CONTACT_LIMIT`, honeypot, hourly cap) stores `contact_messages`; read and close them with `admin_list_messages` / `admin_mark_message_handled`. `public/contact.js` is the modal: every link to `#contact` opens it, `data-topic` preselects a topic.
- `src/mcp/`: `/mcp` (Streamable HTTP, `@nestjs/mcp`). `mcp-auth.ts` is the bearer gate: `ADMIN_MCP_KEY` for `admin_*` tools, hashed agency keys (`api_keys`) for `search_jobs` and `job_changes_since`.
- `public/`: the website, plain HTML/CSS/JS, no build step. Brand: navy #0F1F3D, sunrise #FF6B35, sky #DCE6F5, slate #5B6478, paper #F7F8FB; Sora / Inter / JetBrains Mono. Design source: the "Firstlook Brand" canvas (Website page).
- `src/config.ts`: Zod-validated env; boot aborts on bad config. Add new env vars here and in `.env.example`.

## Rules for every change

- **Never fake a signal.** "Not on LinkedIn" shows only when a job-board check actually ran (`linkedinCheckedAt`); until job-board collection exists the pill stays hidden. A source's first collection is a backfill: jobs are `imported`, dated from the employer's posting date, and never shown as New.
- **A broken fetch never removes jobs.** Failures skip the source; a board that collapses to under a fifth of its open jobs keeps them (`removalsLookSafe`).
- **Only tracked fields make events** (title, region, remote, department, level). Office text alone is a silent update; multi-office feeds rotate it. Duplicated ids in one feed are merged (`mergeDuplicates`). One role posted several times (same employer, title, region, department; per city, per hire or on two boards) is one card: `regroup()` sets `groupedInto` after every run, the card lists every location, folded job URLs 301 to the shown one.
- Admin fixes (`admin_fix_job`) set `manualOverride`; the classifier and reclassify-on-boot leave those jobs alone.
- Snapshots are append-only and stored only when the body hash changes: the archive of what employers published is a long-term asset.
- API values reach the page via `textContent` only (titles come from third-party feeds). Keep it that way.
- **Outbound requests to anything a feed or a web page named go through `src/collect/egress.ts`** (`makeFetcher`, `publicFetch`): public addresses only, checked after DNS and on every redirect, body capped. Never call bare `fetch()` on a third-party URL.
- Endpoints that write rows or start outbound or paid work get a tighter `@Throttle` (`src/throttle.ts`); the default applies to every route.
- Local schema synchronises from entities; production (`DB_SYNCHRONIZE=false`) runs committed migrations on boot. Generate a migration for every entity change before deploying.

## NestJS 12 notes

ESM only: relative imports end in `.js`, use `import.meta.dirname`, mocks are `vi.fn()`. Docs index: https://docs.nestjs.com/llms.txt. Validation is Zod via `StandardSchemaValidationPipe` and `@Query({ schema })` / `@Body({ schema })`. Check first-party `@nestjs/*` packages before adding a library.
