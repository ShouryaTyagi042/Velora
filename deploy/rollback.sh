#!/usr/bin/env bash
# Rollback = point current at the previous release and restart. The database is not rolled
# back: migrations are additive, so the previous binary runs on the newer schema.
#
#   VELORA_HOST=velora@box ./deploy/rollback.sh [release-name]
set -euo pipefail

host="${VELORA_HOST:?set VELORA_HOST=user@box}"
health="${VELORA_HEALTH_URL:-http://127.0.0.1:8080/health}"
root=/opt/velora
target="${1:-}"

if [[ -z "$target" ]]; then
	target="$(ssh "$host" "cat $root/previous 2>/dev/null || true")"
	target="${target#releases/}"
fi
if [[ -z "$target" ]]; then
	echo "rollback: no previous release recorded; pass one of:" >&2
	ssh "$host" "ls -1t $root/releases" >&2
	exit 1
fi

echo "rollback: current -> $target"
ssh "$host" "cd $root && test -x releases/$target/velora-server && ln -sfn releases/$target current.new && mv -T current.new current"
ssh "$host" "sudo systemctl restart velora"
for i in $(seq 1 20); do
	if ssh "$host" "curl -fsS --max-time 2 $health" >/dev/null 2>&1; then
		echo "rollback: $target is live"
		exit 0
	fi
	sleep 1
done
echo "rollback: $target is not healthy either — check: journalctl -u velora -n 100" >&2
exit 1
