#!/bin/sh
# pg_dump sidecar loop (see the db-backup service in docker-compose.prod.yaml).
# One custom-format dump per UTC day into $BACKUP_DIR, rotated after
# $BACKUP_KEEP_DAYS days. Connection comes from the standard PG* env vars.
#
# `sh db-backup.sh once` takes a single dump and exits (used by `make db-backup`).
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"

do_dump() {
  ts="$(date -u +%Y%m%d-%H%M%S)"
  out="$BACKUP_DIR/$PGDATABASE-$ts.dump"
  # Dump to a .tmp name and mv into place so a dump interrupted mid-write can
  # never be mistaken for a restorable backup (by rotation, the healthcheck,
  # or a human picking a file to restore).
  if pg_dump --format=custom --no-owner --file="$out.tmp"; then
    mv "$out.tmp" "$out"
    echo "backup written: $out ($(du -h "$out" | cut -f1))"
    # Rotate only after a successful dump: if dumps start failing, old backups
    # stop aging out instead of draining to zero.
    find "$BACKUP_DIR" -maxdepth 1 -name "$PGDATABASE-*.dump" -mtime +"$KEEP_DAYS" -delete
  else
    rm -f "$out.tmp"
    echo "pg_dump failed for $PGDATABASE" >&2
    return 1
  fi
}

mkdir -p "$BACKUP_DIR"
find "$BACKUP_DIR" -maxdepth 1 -name '*.dump.tmp' -delete

if [ "${1:-}" = "once" ]; then
  do_dump
  exit 0
fi

# Restart-safe daily schedule without cron or date math: dump whenever no dump
# stamped with today's UTC date exists yet. First dump lands right after boot,
# later ones just after midnight UTC. A failed
# attempt is retried on the next tick because today's file still doesn't exist.
while :; do
  today="$(date -u +%Y%m%d)"
  if ! ls "$BACKUP_DIR/$PGDATABASE-$today"-*.dump >/dev/null 2>&1; then
    do_dump || true
  fi
  sleep 300
done
