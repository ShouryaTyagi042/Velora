# Velora

A personal media server — videos and comics on a local disk, streamed to a phone — built as a
learning vehicle for Go, React Native, HTTP, filesystems, PostgreSQL and concurrency.

| Folder | What |
|---|---|
| [`server/`](server/README.md) | Go backend (standard library first) |
| [`mobile/`](mobile/README.md) | React Native app (Expo, expo-router) |
| [`deploy/`](deploy/setup.md) | systemd units, Caddy, backups, deploy/rollback scripts, box runbook |
| [`CHANGELOG.md`](CHANGELOG.md) | every notable change since the M17 baseline; updated in the same commit as the change |

Media is per account: each user's videos and comics live in `$VELORA_MEDIA_DIR/<username>/`
(`movies/`, `comics/`), and a user sees only their own ([server README](server/README.md#library-layout-adr-013-adr-016)).

The curriculum, decisions (ADRs) and learning log live in the engineering archive under
`learning/projects/velora/` — start with its `README.md`.

## Quick start

```sh
cd server && make run                          # terminal 1
cd mobile && npm install                       # the API host is auto-detected in development
EXPO_OFFLINE=1 npx expo start                  # terminal 2, scan the QR with Expo Go
```
