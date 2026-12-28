# Velora

A personal media server — videos and comics on a local disk, streamed to a phone — built as a
learning vehicle for Go, React Native, HTTP, filesystems, PostgreSQL and concurrency.

| Folder | What |
|---|---|
| [`server/`](server/README.md) | Go backend (standard library first) |
| [`mobile/`](mobile/README.md) | React Native app (Expo, expo-router) |
| [`deploy/`](deploy/setup.md) | systemd units, Caddy, backups, deploy/rollback scripts, box runbook |

The curriculum, decisions (ADRs) and learning log live in the engineering archive under
`learning/projects/velora/` — start with its `README.md`.

## Quick start

```sh
cd server && make run                          # terminal 1
cd mobile && cp .env.example .env              # set your Mac's LAN IP (ipconfig getifaddr en0)
npm install && npx expo start                  # terminal 2, scan the QR with Expo Go
```
