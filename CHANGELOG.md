# Changelog

All notable changes to Velora (server, mobile app and deploy files) are recorded here, newest
first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). There are
no releases yet, so everything since the M17 baseline sits under **Unreleased**; a release
(a `v*` tag, which `release.yml` builds) moves it under a version heading.

Every change that alters behaviour, the API, the database schema, configuration or the
library layout gets an entry in the same commit. Breaking changes are marked **Breaking** and
say what to do.

## [Unreleased]

### Added

- **Per-account media folders** (ADR 016). Each account's media lives in its own folder under
  the library root, named after the username and matched ignoring case: the account `shourya`
  reads `$VELORA_MEDIA_DIR/Shourya/movies/…` and `…/Shourya/comics/…`. A user sees, streams,
  tags and tracks only their own items; another user's id answers `404`.
- `POST /api/scan` rescans only the caller's folder, as a job only the caller can see.
  `GET /api/jobs` lists system jobs plus the caller's own.
- Scan warnings for folders with no matching account, loose files at the root, the old
  root-level `movies/`/`comics/`, and two folders that match the same account.
- `velora-admin create-user` prints where the new account's media goes.
- The app's empty states name the signed-in user's folder (`shourya/movies/<actor>/`).
- `VELORA_CORS_ORIGINS`: opt-in CORS so the Expo web build can call the API from a browser,
  exact origins or a wildcard host (`http://*:8081`). Off by default and in production;
  never allows credentials (auth is a bearer token). (`7d61f2a`)
- The app finds the API host by itself in development: the host Metro served the bundle from
  (or the browser page's host on web) on `EXPO_PUBLIC_API_PORT` (default `8080`), so a changed
  LAN IP needs no `.env` edit. `EXPO_PUBLIC_API_URL` still overrides it and is required for
  release builds. (`8c2c0f5`)
- Home opens with a random film clip playing silently, its title over it; tap it for the film,
  pull to refresh for another one. With Reduce Motion on it stays a still.

### Changed

- A long-press preview keeps playing after you let go and while you scroll. It stops when
  another preview starts, when you switch tab or open a video, or when Home is refreshed.
- **Breaking — library layout.** Media at the root (`$VELORA_MEDIA_DIR/movies`, `…/comics`)
  is no longer scanned. Move it into an account folder:
  `mkdir "$VELORA_MEDIA_DIR/<username>" && mv "$VELORA_MEDIA_DIR"/{movies,comics} "$VELORA_MEDIA_DIR/<username>/"`,
  then rescan.
- **Breaking — migration 0012** adds `media.owner_id` (references `users`, cascade) and
  deletes every existing media row, since rows from the old layout have no owner. Their watch
  and reading progress, manual actors and shorts go with them; the next scan rebuilds the
  library, and cache cleanup removes the orphaned thumbnails and clips. Back up first
  (`deploy/backup.sh`) if that progress matters.
- Each account syncs on its own: an account folder without `movies/` or `comics/` is left as
  it was, and one user's scan never marks another's items missing. The whole-library
  "is the drive mounted?" guard now looks for account folders.
- The list indexes lead with `owner_id`. The `/health` library check looks for
  `<username>/movies` or `<username>/comics`.
- Scheduled whole-library scans report counts only in their job result; the warnings (which
  name every user's files) go to the server log.
- `bench/seed.sql` seeds two accounts with 100k items each; `listbench` lists as one of them.
- `mobile/package.json` declares `packageManager: yarn@1.22.22`. The app still installs with npm
  (`package-lock.json`, `npm ci` in CI); with Corepack enabled, npm commands would refuse to run.

### Fixed

- The web build's server render no longer crashes, or warns, when it has no API host to find:
  it resolves the host from the page in the browser and the manifest on native. (`d617b7e`,
  `0e41bee`)
- A file or folder name containing `..` (`Wait... What.mp4`) no longer fails the whole scan and
  stops the server at startup. Migration 0013 narrows the `media_rel_path_relative` check to
  `..` as a whole path segment.

## M0–M17 baseline — 2026-12-28

The rebuild along the build plan, one commit per milestone:

| Milestone | Commit | What |
|---|---|---|
| Phase 0 | `416dba5` | Go `/health` server and Expo app talking over the LAN |
| M1 | `1eb8330` | Media domain types, in-memory repository, first API endpoints |
| M2 | `09af877` | REST layer: error envelope, middleware, graceful shutdown |
| M3 | `ebefc82` | Scan the real library from disk |
| M4 | `988fc2e` | Seekable video streaming with byte ranges |
| M5 | `b373d5d` | The app on real data |
| M6 | `8b31a6c` | Video player with custom controls |
| M7 | `e8062bd` | PostgreSQL persistence and manual actors |
| M8 | `af9b2e0` | Comic reader |
| M9 | `3f00b7e` | Metadata extraction and thumbnails |
| M10 | `b3c6fd4` | Progress tracking and Continue Watching/Reading |
| M10b | `95654a8` | Design system with Liquid Glass |
| M11 | `db4c0fa` | Authentication |
| M12 | `ff58c2b` | Caching and performance, measured |
| M13 | `70c1caa` | Background jobs and bounded concurrency |
| M14 | `7e02324` | Long-press previews |
| M14b | `52f203b` | Shorts mode |
| M15 | `fd5e318` | Testing and observability |
| M16 | `4068f52` | Deployment |
| M17 | `4291d49` | Production hardening, drills before and after |
