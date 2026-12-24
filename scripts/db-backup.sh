#!/bin/sh
# One pg_dump of the prod database into $BACKUP_DIR, then delete every older
# dump: we keep exactly one backup. Run by `make db-backup`, which `make deploy`
# runs first, so the backup is the database as it was before the last deploy.
# Connection comes from the standard PG* env vars.
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
mkdir -p "$BACKUP_DIR"
find "$BACKUP_DIR" -maxdepth 1 -name '*.dump.tmp' -delete

ts="$(date -u +%Y%m%d-%H%M%S)"
out="$BACKUP_DIR/$PGDATABASE-$ts.dump"
# Dump to a .tmp name and mv into place so a dump interrupted mid-write can
# never be mistaken for a restorable backup.
if ! pg_dump --format=custom --no-owner --file="$out.tmp"; then
  rm -f "$out.tmp"
  echo "pg_dump failed for $PGDATABASE; older backup kept" >&2
  exit 1
fi
mv "$out.tmp" "$out"
echo "backup written: $out ($(du -h "$out" | cut -f1))"
# Only after a good dump: a failed one never leaves us with none.
find "$BACKUP_DIR" -maxdepth 1 -name "$PGDATABASE-*.dump" ! -path "$out" -print -delete
