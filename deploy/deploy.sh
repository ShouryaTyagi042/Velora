#!/usr/bin/env bash
# Deploy = a list of steps: build → copy → migrate → switch → restart → health check.
# Any failure after the switch rolls back to the previous release automatically.
#
#   VELORA_HOST=velora@box ./deploy/deploy.sh          (VELORA_ARCH=arm64 for a Pi/ARM VPS)
set -euo pipefail

host="${VELORA_HOST:?set VELORA_HOST=user@box}"
arch="${VELORA_ARCH:-amd64}"
health="${VELORA_HEALTH_URL:-http://127.0.0.1:8080/health}"
root=/opt/velora
cd "$(dirname "$0")/.."

sha="$(git rev-parse --short HEAD)"
if [[ -n "$(git status --porcelain)" ]]; then
	echo "deploy: working tree is dirty; commit first so the release names a real commit" >&2
	exit 1
fi
release="$(date -u +%Y%m%d%H%M%S)-$sha"
build="$(mktemp -d)"
trap 'rm -rf "$build"' EXIT

echo "1/6 build $release for linux/$arch"
(cd server && CGO_ENABLED=0 GOOS=linux GOARCH="$arch" go build -trimpath -ldflags "-s -w" -o "$build/velora-server" ./cmd/server)
(cd server && CGO_ENABLED=0 GOOS=linux GOARCH="$arch" go build -trimpath -ldflags "-s -w" -o "$build/velora-admin" ./cmd/velora-admin)

echo "2/6 copy to $host:$root/releases/$release"
ssh "$host" "mkdir -p $root/releases/$release $root/bin"
scp -q "$build/velora-server" "$build/velora-admin" "$host:$root/releases/$release/"
scp -q deploy/backup.sh deploy/restore.sh "$host:$root/bin/"

echo "3/6 migrate (additive only: the previous binary must still run on the new schema)"
# As the velora user: the DSN uses peer auth on the Unix socket (OS user = DB role).
ssh "$host" "sudo -u velora bash -c 'set -a; . /etc/velora/env; set +a; exec $root/releases/$release/velora-server migrate'"

echo "4/6 switch current -> $release (atomic rename of a symlink)"
ssh "$host" "cd $root && readlink current > previous 2>/dev/null || true; ln -sfn releases/$release current.new && mv -T current.new current"

echo "5/6 restart"
ssh "$host" "sudo systemctl restart velora"

echo "6/6 health"
for i in $(seq 1 20); do
	if ssh "$host" "curl -fsS --max-time 2 $health" >/dev/null 2>&1; then
		echo "deploy: $release is live"
		# Keep the last 5 releases.
		ssh "$host" "cd $root/releases && ls -1t | tail -n +6 | xargs -r rm -rf --"
		exit 0
	fi
	sleep 1
done
echo "deploy: health check failed; rolling back" >&2
"$(dirname "$0")/rollback.sh"
exit 1
