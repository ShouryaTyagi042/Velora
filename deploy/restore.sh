#!/usr/bin/env bash
# Restore a dump into a database (default: a fresh velora_restore, so you can compare before
# swapping). Usage: restore.sh <file.dump> [target_db]
set -euo pipefail

dump="${1:?usage: restore.sh <file.dump> [target_db]}"
target="${2:-velora_restore}"

start=$(date +%s)
dropdb --if-exists "$target"
createdb "$target"
pg_restore --no-owner --exit-on-error --jobs=4 --dbname="$target" "$dump"
echo "restore: $dump -> $target in $(($(date +%s) - start))s"
psql -d "$target" -Atc "select 'schema version ' || max(version) from schema_migrations"
psql -d "$target" -Atc "select 'media ' || count(*) from media union all
                        select 'users ' || count(*) from users union all
                        select 'watch_progress ' || count(*) from watch_progress union all
                        select 'reading_progress ' || count(*) from reading_progress"
cat <<MSG
To make it live: systemctl stop velora; psql -c 'alter database velora rename to velora_old';
psql -c 'alter database $target rename to velora'; systemctl start velora.
MSG
