#!/usr/bin/env bash
# Nightly: dump the database, keep the last N, copy the newest off the box, prove it's readable.
# Media files are not backed up here: the library is the source of truth and lives where you put it.
set -euo pipefail

dir="${VELORA_BACKUP_DIR:-/var/backups/velora}"
keep="${VELORA_BACKUP_KEEP:-14}"
db="${VELORA_BACKUP_DB:-velora}"
mkdir -p "$dir"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="$dir/velora-$stamp.dump"
tmp="$out.partial"

start=$(date +%s)
# Custom format: compressed, and pg_restore can restore selectively or in parallel.
pg_dump --format=custom --no-owner --file="$tmp" "$db"
# A dump that pg_restore can't list is not a backup.
pg_restore --list "$tmp" >/dev/null
mv "$tmp" "$out"
echo "backup: $out ($(du -h "$out" | cut -f1)) in $(($(date +%s) - start))s"

# Rotate: keep the newest $keep.
ls -1t "$dir"/velora-*.dump 2>/dev/null | tail -n +"$((keep + 1))" | while read -r old; do
	rm -f -- "$old"
	echo "backup: removed $old"
done

# Off the box: a backup on the same disk dies with the disk.
if [[ -n "${VELORA_BACKUP_REMOTE:-}" ]]; then
	rsync -a --timeout=120 "$out" "$VELORA_BACKUP_REMOTE"
	echo "backup: copied to $VELORA_BACKUP_REMOTE"
fi
