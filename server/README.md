# velora-server

The Velora backend: a Go HTTP server, `net/http` only. Today it answers `GET /health`.

## Run

```sh
make run      # go run ./cmd/server
make build    # bin/velora-server
make test     # go test -race ./... (Postgres tests skip)
make test-int # + Postgres integration tests against velora_test
make migrate  # apply migrations and exit
go run ./cmd/velora-admin create-user <name>   # make an account (prompts for the password)
make fmt vet  # gofmt + go vet
```

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `VELORA_ADDR` | `:8080` | listen address. `:8080` binds every interface; `127.0.0.1:8080` is loopback only and invisible to the phone. |
| `VELORA_MEDIA_DIR` | — (required) | the library root. Scanned at startup and on `POST /api/scan`. |
| `VELORA_DATABASE_URL` | — (required) | PostgreSQL DSN, e.g. `postgres:///velora?sslmode=disable`. Never logged. |
| `VELORA_MIGRATE` | on | run migrations at startup; `0` to skip and use `velora-server migrate` |
| `VELORA_CACHE_DIR` | OS cache dir + `/velora` | generated files: `thumbs/`, later `previews/`, `shorts/`. Safe to delete; regenerated. |
| `VELORA_WORKERS` | `4` | extraction concurrency (ADR 010; measured in `bench/README.md`) |
| `VELORA_RESCAN_INTERVAL` | off | e.g. `1h`: rescan periodically as well as on demand |
| `VELORA_TRUSTED_PROXY` | off | `1` behind a reverse proxy you control: client IP from `X-Forwarded-For` (rate limits) |
| `VELORA_CORS_ORIGINS` | off | browser origins allowed to call the API, comma-separated; `http://*:8081` matches any host on that port. For the Expo web build in development; the phone app doesn't need it. No credentials are allowed (auth is a bearer token). |
| `SHORTS_CLIPS_PER_VIDEO` / `SHORTS_CLIP_MS` | `3` / `30000` | shorts per film and their length (ADR 015) |
| `VELORA_LOG_FORMAT` / `VELORA_LOG_LEVEL` | `json` / `info` | `text` for a terminal; `debug` shows client aborts and 4xx causes |
| `VELORA_PPROF` | off | `1`: pprof on `127.0.0.1:6060` only |
| `VELORA_MIN_FREE_MB` | `2048` | pause thumbnail/preview/shorts generation below this much free cache disk |
| `VELORA_FFMPEG_NICE` | `10` | ffmpeg runs under `nice` so playback stays responsive during imports |
| `VELORA_TEST_DSN` | unset | integration-test database (wiped each run); unset → Postgres tests skip |

Copy `.env.example` to `.env`; the Makefile loads it.

## Metadata and thumbnails

Needs `ffmpeg` and `ffprobe` on `PATH` (`brew install ffmpeg`); without them the server runs and
thumbnails stay pending. After each scan (and every minute as a fallback) an extraction round
probes new or changed videos with ffprobe and grabs a frame at 10% with ffmpeg, `VELORA_WORKERS`
at a time. Results are keyed on the file's mod time, so unchanged files are never re-done; a file
ffmpeg can't read is retried at most 3 times per version. After metadata, each round runs derived
stages through the same workers: the **preview** (four 3 s cuts at 15/35/55/75%, 360p, no audio,
`+faststart`, into `previews/`), the **storyboard** (one JPEG of up to 100 evenly spaced frames,
at least 1 s apart, for the player's seek bar, into `storyboards/`; 0.2–0.6 MB per film in the
demo library. Films over about 8 minutes use keyframes only: 1.6 s for an hour of 1080p MP4, 10 s
for the same MKV, which has to be read whole) and the **shorts** (3 clips of 30 s spread over 10–85% of the film,
720p + AAC, into `shorts/<fingerprint>/`; films ≤ 60 s are one whole-file clip). Media JSON gains `video`
(`durationMs`, `width`, `height`, `codec`, `fps`, `hasThumbnail`, `hasPreview`, `clipCount`, `storyboard`) and `version` (for `?v=`).

## Accounts and sessions (ADR 008)

No signup endpoint: `velora-admin create-user <name>` (and `set-password`, which signs that user
out everywhere) on the server box. Passwords are bcrypt (cost 12). A login returns a 32-byte random
token; only its SHA-256 is stored. Sessions last 30 days from last use (extended at most daily).
Requires Go 1.26 (golang.org/x/term).

## Progress

One row per (user, item); `PUT` is a state, so replays are harmless. `updated_at` is the client's
`clientTs` and only moves forward (timestamp guard), so a late request can't rewind anyone; a
timestamp more than 5 min in the future is clamped to now. A video counts as finished within 5%
of the end (30 s to 5 min), a comic on its last page. Every `Media` response carries the
requester's `progress`.

## The bin

Binning a video only sets `media.binned_at`: it disappears from lists, search, actors, Shorts and
Continue, its other endpoints answer `404`, and a rescan leaves it binned. Restoring brings back
its progress and actors. Nothing is ever deleted by time.

`POST /api/bin/delete` is the only thing in Velora that removes a media file, and the one
exception to "rows are never deleted" (ADR 004). It works only on items in the caller's own bin,
goes through `os.Root` (no path can leave the library), and holds the scan lock so a scan can't
bring the item back. The row, progress and generated files go too. If the file can't be removed
(no write access, or the drive isn't mounted) nothing changes and the item stays in the bin.

## Performance

Lists use keyset pagination (`after` = the last item's sort key + id), so every page is an index
seek; title search uses a trigram index. List and Continue responses carry a body-hash `ETag`
with `Cache-Control: private, no-cache` (304 when unchanged); thumbnails and pages with the current
`?v=` are `immutable`. Measured on 100k rows in `bench/README.md` (and ADR 009): every list
query under 1 ms after migration 0008, search under 3 ms. No Redis.

## Background work and shutdown

Scans and extraction rounds run in-process and show up in `/api/jobs` (no queue: a restart
re-derives pending work from the database). On `SIGTERM`: stop accepting, drain requests (10 s),
cancel jobs (killing any ffmpeg child), wait for them, then close the database. Drill result in
`bench/README.md`: exit 0 in 0.01 s mid-extraction, nothing orphaned or half-written.

## Observability

- **Logs:** one JSON object per line (`VELORA_LOG_FORMAT=text` for humans): every request with
  method, route path, status, bytes, `Range`, duration and `request_id` (also in the
  `X-Request-ID` response header); jobs and extraction log their ids and outcomes. Keys that look
  like secrets (`password`, `token`, `authorization`, `dsn`, …) are redacted by the handler itself.
- **`GET /metrics`** (Prometheus text; loopback only): requests and latency histograms per route
  pattern, DB pool use and waits, running jobs, extraction done/failed, free disk for the media
  and cache dirs, goroutines, heap.
- **pprof** with `VELORA_PPROF=1`, bound to localhost.
- **CI** (`.github/workflows/ci.yml`): gofmt, vet, `go test -race` against a Postgres service with
  ffmpeg installed; the app's typecheck and lint.

What this telemetry **can't** tell you:

1. **What the phone experienced.** Server latency ends when the last byte leaves; Wi-Fi,
   decoding, buffering stalls and dropped frames happen on the device and are invisible here.
2. **Whether a stream was watched.** A 206 is bytes sent, not seconds seen; a player that
   prefetches and is closed looks the same as one that played. Progress rows are the only
   watching signal, and they are throttled and client-reported.
3. **Why a request never arrived.** A phone that can't reach the server (wrong IP, AP isolation,
   expired certificate, the box asleep) produces no log line and no metric.
4. **Anything about a single bad item from the aggregates.** Routes are labelled by pattern, so
   one broken file is a 404 among many; find it by `request_id` in the logs.
5. **Silent wrongness.** A thumbnail of the wrong frame, a comic page out of order or a clip
   with no audio all return 200.

## Hardening (M17)

Failure drills, before and after: `deploy/drills.md`. Rate limits per user (or per IP without a
session) in three tiers — media 1200/min, API 300/min, anonymous 60/min, plus login 10/min —
answer `429` with `Retry-After`. Every response carries `nosniff`, `no-referrer`,
`X-Frame-Options: DENY` and `CSP default-src 'none'`. A scan in which no account folder has
`movies/` or `comics/` (an unmounted drive) changes nothing; nor does an account folder that
lost both. Cleanup runs at startup and hourly.

### Input bounds

| Input | Bound | Enforced by |
|---|---|---|
| request headers | 64 KB | `MaxHeaderBytes` → 431 |
| JSON body | 64 KB, one object, no unknown fields | `decode` → 400/413/415 |
| `kind` / `sort` | `video\|anime\|video,anime\|comic` / `title\|recent` | handler → 400 |
| `actor`, `tag`, `q` | 1–200 bytes | handler → 400 |
| actor name (add) | 1–100 characters after trimming | handler → 400 |
| tag (add) | 1–40 characters after trimming | handler → 400 |
| `limit` | 1–200 (shorts 1–50) | handler → 400 |
| `after` / `cursor` | opaque, ≤ 1 KB | handler → 400 |
| shorts `seed` | ≤ 64 characters | handler → 400 |
| bin delete `ids` | 1–1000 | handler → 400 |
| page `n` | integer, 1…pageCount | handler → 400/404 |
| progress `durationMs` | 1 ms – 7 days; `positionMs` ≤ duration (+5 s slack, clamped) | handler → 400; DB check |
| progress `pageCount` | 1–100 000; `page` within it | handler → 400; DB check |
| `clientTs` | required; > 5 min ahead is clamped to now | handler |
| password | 8 characters – 72 bytes | `auth` (bcrypt's limit) |
| media title / rel_path | 1–1000 chars / relative, no `..` | DB check (migration 0011) |

## Database

`createdb velora && createdb velora_test`. Migrations live in `migrations/` (plain SQL, embedded in
the binary), run in order, each once and in its own transaction; a failed one stops startup.
A scan is one transaction: upsert every item, re-sync folder actor links, mark unseen items
missing (never deleted). `make test-int` runs the shared repository contract against Postgres
as well as the in-memory store.

## Library layout (ADR 013, ADR 016)

Each account has its own folder under the root, named after its username (matched ignoring
case, so the account `shourya` reads `Shourya/`). A user sees only the media in their folder.

```text
$VELORA_MEDIA_DIR/
└── <username>/
    ├── movies/<actor>/…/<title>.mp4|mkv|webm|mov|m4v   # first folder under movies/ = the actor
    ├── movies/<title>.mp4                              # a video with no actor
    ├── anime/<series>/…/<title>.mp4|…                  # first folder under anime/ = the series
    ├── anime/<title>.mp4                               # anime with no series
    └── comics/<title>/<pages>.jpg|png|webp|gif         # one folder = one comic, pages in natural order
```

Add a user with `velora-admin create-user <name>`, then `mkdir "$VELORA_MEDIA_DIR/<name>"` and
put their `movies/`, `anime/` and `comics/` in it. Anime are videos (`kind` is `video`, with `"anime":true`)
that lists keep apart; a series is stored and edited like an actor. By title, episodes sort by their
path under the series, numbers as numbers, so `Season 1/2` comes before `Season 1/10` and `Season 2/1`. Hidden files are ignored. A folder with no matching
account, loose files at the root, the old root-level `movies/`/`comics/`, empty comic folders
and folders inside a comic are reported as scan warnings. Ids are a hash of the path from the
root, so a rename (of a file or of the account folder) is a new item.

Each account is synced on its own: an account folder without `movies/`, `anime/` or `comics/` is left as
it was, and one user's scan never touches another's items. `POST /api/scan` rescans only the
caller's folder, as a job only they can see; `GET /api/jobs` lists system jobs plus the
caller's own. Another user's media id answers `404`, exactly like an id that doesn't exist.

Moving from the single-library layout: migration 0012 drops the old rows (they have no owner;
progress and manual actors on them are lost), then
`mkdir "$VELORA_MEDIA_DIR/<username>" && mv "$VELORA_MEDIA_DIR"/{movies,comics} "$VELORA_MEDIA_DIR/<username>/"`
and rescan.

## Reaching it from the phone

1. Phone and Mac on the same Wi-Fi, one without AP/client isolation (or the phone on the Mac's hotspot).
2. Server bound to all interfaces (the default).
3. Mac's LAN IP: `ipconfig getifaddr en0`. Check from the phone's browser: `http://<mac-ip>:8080/health`.

macOS asks to allow incoming connections the first time the binary listens — allow it.

## Curriculum

Engineering archive → `learning/projects/velora/00-project-setup.md` onwards.

## API

Every response carries `X-Request-ID`. Everything except `GET /health` and `POST /api/auth/login`
needs `Authorization: Bearer <token>` — media URLs (stream, pages, thumbnails) included. Errors share one envelope:

```json
{"error":{"code":"validation|unauthorized|not_found|conflict|rate_limited|unavailable|internal","message":"…"}}
```

| Method + path | Returns |
|---|---|
| `GET /health` | readiness (no auth): `200 {"status":"ok","checks":{…}}`, or `503 "degraded"` naming the failing check (database, library mounted, disk) |
| `POST /api/auth/login` `{"username","password"}` | `{"token","expiresAt","user"}`; `401` wrong credentials; `429` after 5 quick tries |
| `POST /api/auth/logout` | `204`; the token stops working |
| `GET /api/auth/me` | `{"id","username"}` |
| `GET /api/media?kind=video\|anime\|video,anime\|comic&actor=&tag=&list=favorites\|watch-later&q=&sort=title\|recent\|duration\|played\|random\|saved&order=asc\|desc&limit=&after=` | `{"items":[Media],"nextCursor","total"}` (`total` of all pages, on the first one only); `kind=video` leaves anime out; `q` matches titles, actors' names and tags; `sort=saved` (last put on the list first) needs `list`; `order` turns the sort around (default: `asc` for title, `desc` for the others, so newest, longest, latest and last saved first; ignored by random; give the same `order` with `after`); `sort=random` shuffles on every request and has neither `nextCursor` nor `total`; 60 per page by default (max 200); pass `nextCursor` as `after` for the next page; ETag/304 |
| `GET /api/media/{id}` | `Media`, or `404` |
| `GET /api/media/{id}/thumbnail?v=` | JPEG for a video (`202` + `Retry-After` while extraction is pending), page 1 for a comic; immutable with the current `v` |
| `GET\|HEAD /api/media/{id}/stream` | the video file: `200`, `206` + `Content-Range` for `Range`, `416` past the end, `304` on `If-Modified-Since`; `400` for a comic |
| `GET /api/media/{id}/pages` | `{"pageCount","version"}` for a comic; `404` otherwise |
| `GET /api/media/{id}/pages/{n}?v=` | page `n` (1-based) as an image; `immutable` when `v` is the current version; `400` junk `n`, `404` out of range |
| `PUT /api/media/{id}/progress` | video `{"positionMs","durationMs","clientTs"}` / comic `{"page","pageCount","clientTs"}` → the row as stored; an older `clientTs` is accepted and ignored |
| `GET /api/media/{id}/progress` | the row, or `404` if never started |
| `GET /api/continue` | `{"watching":[Media],"reading":[Media]}`: unfinished, most recent first (20 each); ETag/304 |
| `GET /api/media/{id}/preview?v=` | the long-press montage (muted 360p MP4, ranges, immutable); `404` until generated |
| `GET /api/media/{id}/storyboard?v=` | the sheet of seek thumbnails (JPEG, immutable), laid out as the media's `video.storyboard` says; `404` until generated |
| `POST /api/media/{id}/bin` | `204`; hides a video everywhere but the bin; idempotent; `400` for a comic |
| `GET /api/bin` | `{"items":[Media]}` with `binnedAt`, newest first; ETag/304 |
| `GET /api/bin/{id}/thumbnail?v=` | the thumbnail of a binned video |
| `POST /api/bin/{id}/restore` | `204`; idempotent |
| `POST /api/bin/delete` `{"ids":[…]}` | **deletes the files**; `{"deleted":[id],"failed":[{"id","message"}]}`; only items already in the caller's bin |
| `GET /api/shorts?kind=&seed=&cursor=&limit=` | `{"seed","items","nextCursor"}`: a seeded shuffle of video clips (`clipUrl`, `startMs`) and comic pages from the start, middle and end (`pageUrls`, with `pages` their numbers); no seed = new shuffle; `kind` as for `/api/media` |
| `GET /api/shorts/actors` | `{"items":[{"name","clipUrls"}]}`: per actor, the middle clip of up to 6 of their films, picked at random each time; actors without clips are left out; `kind=anime` for series |
| `GET /api/shorts/{id}/{n}.mp4?v=` | one clip (720p, AAC, ranges, immutable) |
| `GET /api/actors` | `{"items":[{"name","videoCount","durationMs","addedAt","portrait":{"mediaId","version"}}]}`; `addedAt` is when their first video was added; `portrait` is the video whose thumbnail stands for the actor (fewest actors, then added first), absent until one has a thumbnail; `kind=anime` lists series instead, and the other actor endpoints take a series' name |
| `POST /api/media/{id}/actors` `{"name"}` | `200` Media; idempotent; `400` for a comic or a bad name |
| `DELETE /api/media/{id}/actors/{name}` | `204`; `409` for a folder actor; `404` if not linked |
| `PUT\|DELETE /api/actors/{name}/portrait` `{"mediaId","keepPicture"}` | `204`; that video plays on the actor's page and its thumbnail stands for them, or the automatic choice again; with `keepPicture` their picture stays as it is and `GET /api/actors` has it as `picture`; `409` if it has no thumbnail; `portraitChosen` in `GET /api/actors` |
| `PUT\|DELETE /api/actors/{name}/face` `{"mediaId","positionMs"}` | `204`; the frame there is the actor's picture, or their portrait again; `404` if they aren't in that video, `409` if no picture can be taken there; `faceVersion` in `GET /api/actors` |
| `GET /api/actors/{name}/face?v=` | JPEG of the chosen frame; `404` without one |
| `PUT\|DELETE /api/media/{id}/favorite` · `…/watch-later` | `204`; idempotent; videos and comics; `favorite` / `watchLater` in Media and Shorts |
| `GET /api/tags` | `{"items":[{"name","count","cover":{"mediaId","version"},"coverChosen"}]}`, by name; `cover` is the chosen video or the newest item; a tag on nothing isn't listed |
| `PUT\|DELETE /api/tags/{name}/cover` `{"mediaId"}` | `204`; that video stands for the tag, or the newest item again; `404` if it isn't tagged with it, `409` without a thumbnail |
| `POST /api/media/{id}/tags` `{"name"}` | `200` Media; idempotent; "comedy" joins an existing "Comedy" |
| `DELETE /api/media/{id}/tags/{name}` | `204`; `404` if not tagged with it |
| `POST /api/scan` | `202 {"jobId","started"}` + `Location`; a scan already running is joined, not duplicated |
| `GET /api/jobs` · `GET /api/jobs/{id}` | recent jobs (scan, extract, …): `status` running/done/failed/canceled, `done`/`total`, `result` |

`Ctrl-C` / `SIGTERM` stops accepting connections and drains in-flight requests for up to 10 s.
