# velora-mobile

The Velora app: React Native via Expo (managed workflow, Expo Go), routes with expo-router in
`src/app/`. Today it has one screen that fetches the server's `/health`.

## Run

```sh
cp .env.example .env     # optional: the API address is auto-detected in dev
npm install
npx expo start           # scan the QR code with Expo Go
```

## Environment

| Variable | Example | Meaning |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | unset | overrides the server address. Unset in dev: the app uses the host Metro served the bundle from (the Mac's LAN IP) on `EXPO_PUBLIC_API_PORT`. Required for release builds. Never `localhost` — on the phone that's the phone. |
| `EXPO_PUBLIC_API_PORT` | `8080` | the Go server's port when the address is auto-detected. |

`EXPO_PUBLIC_` variables are inlined into the JS bundle, so only put values here that are safe to
ship to a device. Restart `expo start` after changing `.env`.

## Reaching the server from the phone

Same Wi-Fi as the Mac, no client isolation, server listening on `:8080`. If the screen shows
"Network request failed", open `http://<Mac LAN IP>:8080/health` in the phone's browser first (Settings shows the address the app is using).

## Curriculum

Engineering archive → `learning/projects/velora/00-project-setup.md` onwards.

## Production builds

`eas.json` sets `EXPO_PUBLIC_API_URL` per build profile; replace `velora.example.com` with your
HTTPS address (Caddy or Tailscale, see `deploy/setup.md`), then
`npx eas-cli@latest build --profile preview` (internal) or `--profile production`.

## Cleartext HTTP

Expo Go allows plain `http://` to the LAN. A production (EAS) build does not: iOS App Transport
Security and Android's cleartext policy block `http://` media and API requests. Before shipping a
build, serve the API over HTTPS (M16: Caddy, or Tailscale's HTTPS names) rather than adding ATS
exceptions.

## Playback formats

The server streams files as they are (ADR 005: no transcoding). iOS plays MP4/MOV/M4V with
H.264/HEVC + AAC; it can't play MKV or WebM, and the player shows an error view for them.
Android plays all five.
