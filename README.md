<p align="center">
  <img src="public/og.png" alt="firstlook — Every new iGaming job, the moment it appears" width="720">
</p>

<p align="center">
  <a href="https://firstlookroles.com"><b>firstlookroles.com</b></a>
</p>

<p align="center">
  <img alt="CI" src="https://github.com/mtrumpiskis/firstlook/actions/workflows/ci.yml/badge.svg">
  <img alt="NestJS 12" src="https://img.shields.io/badge/NestJS-12-E0234E">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1">
  <img alt="MCP server" src="https://img.shields.io/badge/MCP-server-0F1F3D">
</p>

firstlook reads the careers pages of **over 130 iGaming employers every hour** and lists every open role in Europe on one page, stamped with the moment it first appeared. No recruiters, no reposted ads, no listings that closed months ago.

![The firstlook job feed: new iGaming roles in Europe, filterable by country, remote and job family](docs/screenshot.png)

## What you get

- **Straight from the source.** 22 adapters read the employers' own hiring software (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Personio, Teamtailor and more), so a role shows up within the hour.
- **Honest dates.** "Posted 3 days ago" only when the employer says so, otherwise "first seen". Roles open 90+ days are flagged.
- **One role, one card.** The same job posted per city, per hire or on two boards is folded into a single listing.
- **Hiring activity, facts only.** Per employer: open roles, roles opened and closed in the last 90 days, and how long roles usually stay up. No scores, no labels.
- **AI summaries** of every description, so you can skim before you click.
- **A daily email** with the new roles that match your regions and job families. Double opt-in, one-click unsubscribe.
- **An MCP server**, so recruiters and AI agents can search jobs and follow changes.

## How it works

```mermaid
flowchart LR
  A[Employers' hiring systems] -->|hourly| B[22 adapters]
  B --> C[Diff engine]
  C --> D[(Postgres:<br/>jobs, versions,<br/>events, snapshots)]
  D --> E[Website + SEO pages]
  D --> F[Daily email digest]
  D --> G[MCP server]
  D --> H[AI summaries]
```

## Built with

| | |
| --- | --- |
| Backend | NestJS 12 (ESM), TypeScript, TypeORM, PostgreSQL |
| Frontend | Plain HTML, CSS and JS; server-rendered pages for search engines |
| AI | OpenAI Responses API with a strict JSON schema |
| Tests | Vitest, with fixtures trimmed from real feed responses |
| Hosting | Docker Compose on a Raspberry Pi, behind a Cloudflare Tunnel |

## Run it locally

```bash
cp .env.example .env
make dev-db          # Postgres on localhost:5434
npm install
npm run start:dev    # http://localhost:3000
```

Set `COLLECT_ON_BOOT=true` in `.env` to collect right away. `make help` lists every command.

---

© firstlook. The source is public to read; it is not licensed for reuse.
