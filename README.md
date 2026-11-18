# firstlook

Every new iGaming job, the moment it appears.

firstlook reads the hiring-software feeds of iGaming employers every hour and lists every open role on one public page, with the time it first appeared. Visitors see 10 jobs; a free sign-up shows the rest. Agencies and the founder can also query it through MCP.

## Run it locally

```bash
cp .env.example .env
make dev-db          # Postgres on localhost:5434
npm install
npm run start:dev    # http://localhost:3000
```

Set `COLLECT_ON_BOOT=true` in `.env` to collect right away instead of waiting for the next hour.

Or everything in Docker: `make dev`.

## Run it in production (Raspberry Pi)

```bash
cp .env.example .env   # set DB_NAME, DB_USERNAME, DB_PASSWORD, ADMIN_MCP_KEY (openssl rand -hex 32)
make up                # app, Postgres, daily backups, autoheal
make up PROFILES=tunnel  # plus a Cloudflare Tunnel (set TUNNEL_TOKEN)
```

Keep Docker's data on the USB SSD, and copy `./backups` off the Pi.

## MCP

`POST /mcp` with `Authorization: Bearer <key>`. The admin key (`ADMIN_MCP_KEY`) manages sources, runs collections, fixes jobs and issues agency keys; agency keys can only search jobs and read recent changes.

See `AGENTS.md` for the code map and rules.
