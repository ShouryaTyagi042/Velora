# Failure drills

Each drill: what happened before M17, what changed, what happens now, and how it was proven.
Run 2026-12-28 on an M-series Mac against an isolated environment (a throwaway Postgres cluster
on :5499, a hardlinked copy of the test library, the server on :8092). Drills that need a real
box (8, 11) are proven by configuration and the runbook; rerun them there.

| # | Drill | Before | Fix | After |
|---|---|---|---|---|
| 1 | **Hammering** — 500 rapid authenticated `GET /api/media` | 500 × 200: nothing stops a client | Token-bucket limits per user (API 300/min burst 120, media 1200/min burst 300) or per IP without a session (60/min); `429` + `Retry-After`; `velora_rate_limited_total{tier}` | 130 × 200, 370 × 429 with `Retry-After: 1` |
| 2 | **Huge requests** — a 900 KB header; oversized JSON bodies | header accepted (Go default allows 1 MB) | `MaxHeaderBytes` 64 KB, `ReadTimeout` 30 s; bodies already capped at 64 KB by `decode` (413) | `431 Request Header Fields Too Large` |
| 3 | **Slowloris** — headers trickled one line per second | closed after 6.1 s (`ReadHeaderTimeout`, M2) | — | unchanged: closed in ~6 s |
| 4 | **Disk full** — cache disk below the threshold | generation keeps writing until writes fail | `VELORA_MIN_FREE_MB` (2 GB) gate before every round; `/health` disk check; `velora_generation_paused` | generation paused, 0 failures counted, `/health` 503 "generation paused", resumes when space returns (unit-tested) |
| 5 | **Corrupt media** — 300 KB of random bytes named `.mp4` | 3 attempts then stops; server up; but the app said "Preparing…" forever | `Media.unreadable` when every attempt failed for this file version | `unreadable: true`; the app shows "Can't read this file" |
| 6 | **Postgres down** — stop the database under load | `/health` 200 `ok`; API `500 internal` | readiness `/health` (DB ping, library, disk) → 503 `degraded` with per-check body; connection errors map to `503 unavailable` + `Retry-After` | `/health` 503 `{"database":"driver: bad connection"}`; API 503 `unavailable`; both recover on restart without a server restart |
| 7 | **kill -9 mid-job** — SIGKILL during extraction | 4 `.tmp-*` files left in the cache; pending work re-derived on restart | cleanup at startup (all temps: nothing is generating yet) and hourly (temps > 1 h, unreferenced cache files > 1 h, items missing > 30 days, expired sessions) | restart removed all 4 (408 KB); extraction resumed from the database |
| 8 | **Reboot** | — | `velora.service` `WantedBy=multi-user.target`, `After=postgresql`; `Restart=on-failure` with a start limit; backups `Persistent=true` | by configuration; verify on the box with `sudo reboot` then `curl /health` |
| 9 | **Failed migration** | refused to start (M7 runner: one tx per migration) | test added: a migration that fails mid-way leaves no table and the version unchanged; deploys migrate *before* switching, so a failure never reaches the running service | `TestFailedMigrationRollsBack` |
| 10 | **Media drive unplugged** — library root emptied, then rescan | **everything marked missing: 0 items visible** | scan refuses when neither `movies/` nor `comics/` exists (an empty mount point); `/health` library check; startup serves what the DB knows | scan job `failed` with "is the drive mounted? nothing was changed"; all 8 items still visible; `/health` 503 |
| 11 | **Certificate expiry** | — | Caddy renews automatically (ACME); an external pinger on `https://…/health` alerts on TLS errors and on 503 | by configuration; check `caddy list-certificates` / the pinger |
| 12 | **Restore under pressure** | — | `deploy/restore.sh` into a fresh DB with row counts and swap commands; runbook §6 | local drill (M16): schema 10, matching counts, < 1 s |

Also in M17: security headers on every response (`nosniff`, `no-referrer`, `DENY`, `CSP
default-src 'none'`), `no-store` on errors, input bounds enforced in handlers and by migration
0011's check constraints (added `NOT VALID`, then `VALIDATE`), unit limits (`MemoryMax=1G` with
`GOMEMLIMIT=768MiB`, `LimitNOFILE`, `CPUQuota=300%`, `KillMode=mixed`), ffmpeg under `nice 10`.

## External pinger

Point any uptime checker (Uptime Kuma on another machine, healthchecks.io, a cron on your
laptop) at `https://velora.example.com/health` every minute and alert on anything but 200. It is
the only thing that notices drills 8 and 11 and "the box is off": no log line can.
