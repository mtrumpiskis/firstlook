COMPOSE := docker compose -f docker-compose.prod.yaml $(foreach p,$(PROFILES),--profile $(p))
COMPOSE_DEV := docker compose -f docker-compose.local.yaml

.PHONY: help dev dev-db dev-down dev-logs up down restart build deploy smoke logs ps psql sh db-backup db-restore

help:
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

dev: ## Start the local dev stack with hot reload (foreground)
	$(COMPOSE_DEV) up

dev-db: ## Start only local Postgres (on :5434), to run the app with npm run start:dev
	$(COMPOSE_DEV) up -d postgres

dev-down: ## Stop the local dev stack (data kept)
	$(COMPOSE_DEV) down

dev-logs: ## Tail logs from the local dev stack
	$(COMPOSE_DEV) logs -f --tail=200

up: ## Start the prod stack in the background (PROFILES=tunnel adds cloudflared)
	$(COMPOSE) up -d

down: ## Stop prod containers (volumes and ./backups kept)
	$(COMPOSE) down

restart: ## Restart all prod services
	$(COMPOSE) restart

build: ## Rebuild the app image
	$(COMPOSE) build app

deploy: ## Back up the DB (keeps only that one), pull, rebuild, recreate (migrations run on app boot), smoke-check
	$(MAKE) db-backup
	git pull --ff-only
	$(MAKE) build
	$(COMPOSE) up -d --remove-orphans
	$(MAKE) smoke

smoke: ## Wait for /health/ready on the local port
	@for attempt in $$(seq 1 40); do \
		if curl --connect-timeout 3 --max-time 10 -fsS "http://127.0.0.1:$${PORT:-3000}/health/ready" >/dev/null 2>&1; then \
			echo "Smoke check passed"; exit 0; \
		fi; sleep 3; \
	done; echo "Smoke check failed"; exit 1

logs: ## Tail logs from all prod services
	$(COMPOSE) logs -f --tail=200

ps: ## Show prod service status
	$(COMPOSE) ps

psql: ## Open psql on the prod database
	$(COMPOSE) exec postgres sh -c 'psql -U $$POSTGRES_USER -d $$POSTGRES_DB'

sh: ## Shell into the running app container
	$(COMPOSE) exec app sh

db-backup: ## pg_dump into ./backups, then delete older dumps (only one is kept)
	$(COMPOSE) run --rm db-backup

db-restore: ## Overwrite the prod DB from a dump: make db-restore FILE=backups/<name>.dump
	@test -n "$(FILE)" || { echo "usage: make db-restore FILE=backups/<name>.dump"; exit 1; }
	@test -f "$(FILE)" || { echo "$(FILE) not found"; exit 1; }
	@printf 'This OVERWRITES the live database with %s. Type yes to continue: ' "$(FILE)"; \
	read ans; [ "$$ans" = yes ] || { echo "aborted"; exit 1; }
	$(COMPOSE) stop app
	$(COMPOSE) exec -T postgres sh -c 'pg_restore -U $$POSTGRES_USER -d $$POSTGRES_DB --clean --if-exists --no-owner' < $(FILE)
	$(COMPOSE) start app
	$(MAKE) smoke
