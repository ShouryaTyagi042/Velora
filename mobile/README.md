# velora-mobile

The Velora app: React Native via Expo (managed workflow, Expo Go), routes with expo-router in
`src/app/`. Today it has one screen that fetches the server's `/health`.

## Run

```sh
cp .env.example .env     # then set EXPO_PUBLIC_API_URL
npm install
npx expo start           # scan the QR code with Expo Go
```

## Environment

| Variable | Example | Meaning |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `http://192.168.1.25:8080` | the Go server, by the Mac's LAN IP (`ipconfig getifaddr en0`). Never `localhost` — on the phone that's the phone. |

`EXPO_PUBLIC_` variables are inlined into the JS bundle, so only put values here that are safe to
ship to a device. Restart `expo start` after changing `.env`.

## Reaching the server from the phone

Same Wi-Fi as the Mac, no client isolation, server listening on `:8080`. If the screen shows
"Network request failed", open `EXPO_PUBLIC_API_URL/health` in the phone's browser first.

## Curriculum

Engineering archive → `learning/projects/velora/00-project-setup.md` onwards.
