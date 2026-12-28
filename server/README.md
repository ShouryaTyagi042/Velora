# velora-server

The Velora backend: a Go HTTP server, `net/http` only. Today it answers `GET /health`.

## Run

```sh
make run      # go run ./cmd/server
make build    # bin/velora-server
make test     # go test ./...
make fmt vet  # gofmt + go vet
```

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `VELORA_ADDR` | `:8080` | listen address. `:8080` binds every interface; `127.0.0.1:8080` is loopback only and invisible to the phone. |
| `VELORA_MEDIA_DIR` | — (required) | the library root. Scanned at startup and on `POST /api/scan`. |

## Library layout (ADR 013)

```text
$VELORA_MEDIA_DIR/
├── movies/<actor>/…/<title>.mp4|mkv|webm|mov|m4v   # first folder under movies/ = the actor
├── movies/<title>.mp4                              # a video with no actor
└── comics/<title>/<pages>.jpg|png|webp|gif         # one folder = one comic, pages in natural order
```

Hidden files are ignored; anything else at the root, empty comic folders and folders inside a
comic are reported as scan warnings. Ids are a hash of the path, so a rename is a new item.

## Reaching it from the phone

1. Phone and Mac on the same Wi-Fi, one without AP/client isolation (or the phone on the Mac's hotspot).
2. Server bound to all interfaces (the default).
3. Mac's LAN IP: `ipconfig getifaddr en0`. Check from the phone's browser: `http://<mac-ip>:8080/health`.

macOS asks to allow incoming connections the first time the binary listens — allow it.

## Curriculum

Engineering archive → `learning/projects/velora/00-project-setup.md` onwards.

## API

Every response carries `X-Request-ID`. Errors share one envelope:

```json
{"error":{"code":"validation|not_found|internal|not_implemented","message":"…"}}
```

| Method + path | Returns |
|---|---|
| `GET /health` | `{"status":"ok"}` |
| `GET /api/media?kind=video\|comic&actor=<name>` | `{"items":[Media]}` sorted by title; `400` on a bad `kind` or empty `actor` |
| `GET /api/media/{id}` | `Media`, or `404` |
| `GET /api/media/{id}/thumbnail` | `501` (until M9) |
| `GET\|HEAD /api/media/{id}/stream` | the video file: `200`, `206` + `Content-Range` for `Range`, `416` past the end, `304` on `If-Modified-Since`; `400` for a comic |
| `POST /api/scan` | `{"found","warnings","durationMs"}` — rescans now, synchronously |

`Ctrl-C` / `SIGTERM` stops accepting connections and drains in-flight requests for up to 10 s.
