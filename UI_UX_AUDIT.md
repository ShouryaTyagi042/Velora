# Velora UI/UX audit

Date: 2026-12-30. Scope: `mobile/` (Expo SDK 58: iOS, Android and the web build). This describes the
app **before** the redesign; what was done about each item is in `UI_UX_CHANGELOG.md`.

## Second pass: the library around people

The rest of this file is the first audit. The second asked how well the app shows what is in it.

**How it fits together.** Expo Router screens over a bearer-token API. Actors are not entities:
they are names tagged on videos, from the folder a film is in or added by hand. So there is no
actor id or photo, and a page is addressed by name. Every film already had a thumbnail.

| # | Finding |
|---|---|
| A1 | Actors were only a row of pills that filtered Videos. No page, no picture, no way to browse them |
| A2 | The API gave a name and a count, nothing to draw |
| A3 | Pills for both filter and sort took the top of every list, and two sorts were too few |
| A4 | Watched and unwatched films looked nearly alike in a grid |
| A5 | Comics used the video layout; covers read as small posters |
| A6 | Search was blank until you typed |
| A7 | File facts and actions had the same weight as Play |
| A8 | Shorts: the title did nothing, sound was an invisible tap, no way to move without swiping |
| A9 | Restore and delete were look-alike icons; confirmations were the system's |

## How this was done

- Read every screen, component and hook under `mobile/src`, plus the server endpoints they call.
- Ran the web build against an isolated demo library (generated videos, comics, one damaged file
  and one very long title) and used it at phone size.
- Items marked **seen** were observed running. Items marked **code** come from reading the source;
  native-only behaviour (haptics, Liquid Glass, rotation) could not be run on this machine.

## The product in one paragraph

A private media server with a phone client. The job is: *open the app, find something, watch it,
come back to it later*. Films are organised by folder (= actor); there is no other metadata, so
thumbnails, titles, actors, duration and progress carry the whole browsing experience.

| Journey | Before | Steps to picture |
|---|---|---|
| Continue last film | Home → card → detail page → "Resume from…" | 3 taps |
| Watch something new | Home/Videos → card → scroll past a form → Play | 3 taps |
| Next film by the same actor | close player → back → tap chip → find it again | 5+ taps |
| Watch in landscape | open system player, lose the app's controls | not possible in the app's own player |

## Architecture notes

- Navigation: expo-router stack over five native tabs (Home, Videos, Comics, Shorts, Search).
- Styling: `StyleSheet` + tokens in `theme/tokens.ts`. The tokens are good and are kept.
- Playback: one `expo-video` player per player screen; `usePlayerStatus` turns events into state;
  `useProgressSync` saves locally first and sends at most every 10 s. This is sound and is kept.
- Other players: a preview player per tab, the Home film, and a pool of three for Shorts.

## Findings: the player

| # | Component | Problem | Why it matters | Severity | Proposed solution |
|---|---|---|---|---|---|
| P1 | Player | The app is locked to portrait, so a 16:9 film uses about a quarter of the screen. The "Full screen" button hands over to the system player, with different controls. (code) | Watching in landscape is the core use of a video app | Critical | Let only the player rotate; replace the button with one that turns the picture while keeping our controls |
| P2 | Player (web) | The `<video>` keeps its intrinsic size, so the picture is cropped and pinned top-left. (seen) | The film is unwatchable in a browser | Critical | Give the video an explicit 100% width and height |
| P3 | Player | Nothing happens at the end: a frozen frame. (code) | Dead end; the next film is 5+ taps away | High | End card: next film by the same actor, replay, close. No forced autoplay |
| P4 | Player | Pauses on *any* app-state change, including pulling down Control Center or a notification banner. (code) | Changing brightness stops the film | High | Pause only when the app really goes to the background |
| P5 | Seek bar | Tapping the bar does nothing on iOS, there is no buffered range, and the time label sits far from the thumb. (code) | Seeking is the most used control after play | High | A purpose-built scrubber: 44 pt target, tap or drag anywhere, buffer shown, time follows the thumb |
| P6 | Player | No double-tap to skip. The 10 s buttons only work with controls up. (code) | Every current player has trained this gesture | High | Double-tap left/right to skip, repeat to add up, with on-screen feedback |
| P7 | Player | No playback speed, subtitle or audio track selection, though the engine exposes all three. (code) | Embedded subtitles and second audio tracks are unreachable | High | One "Playback options" panel: speed always, tracks when the file has them |
| P8 | Player (web) | No keyboard support, no volume control, controls don't appear on mouse move. (seen) | Breaks every desktop expectation | High | Space, arrows, J/K/L, M, F, 0–9, Esc; hover to reveal; click to pause; double-click for full screen |
| P9 | Buffering | The spinner is drawn on top of the play button. (code) | Two overlapping symbols, unclear state | Medium | Spinner replaces the glyph inside the button |
| P10 | Player errors | Shows the raw decoder message; "Try again" restarts from zero. (code) | Not actionable, and loses your place | Medium | Plain cause and next step; retry where you were |
| P11 | Player | The title comes from the URL and there is no other context; opened directly by URL it is blank and Close does nothing. (code) | Trapped screen | Medium | Load the media itself; Close falls back to Home |
| P12 | Player | Remaining time isn't shown. (seen) | "Do I have time to finish this?" | Low | Tap the right-hand time to switch between total and remaining |

## Findings: browsing

| # | Component | Problem | Why it matters | Severity | Proposed solution |
|---|---|---|---|---|---|
| B1 | Continue Watching | Tapping opens the detail page, not the film. (seen) | The most common journey costs an extra screen every time | High | Card resumes immediately; a separate info button opens details |
| B2 | Detail page | The resume point is read once. After watching, the page still shows the old position. (code) | The button lies | High | Re-read on focus |
| B3 | Detail page | A finished film still offers "Resume from" a point in the credits, because the local copy outranks the server's "completed". (code) | Resumes into the last seconds | High | One rule for both sources, matching the server's definition of finished |
| B4 | Detail page | An always-open "Add actor" form sits above Play. (seen) | A rare admin task outranks the only reason to be here | High | Play directly under the title; adding an actor behind a small chip |
| B5 | Detail page | No "start over", and no way to drop something from Continue Watching. (code) | An abandoned film stays on Home for ever | High | "Start over" and "Mark as watched" when in progress |
| B6 | Detail page | Damaged files still offer Play. (code) | Guaranteed failure | Medium | Disable, and say why |
| B7 | Detail page | Dead end below the button. (seen) | Nothing to do but go back | Medium | "More with …" row |
| B8 | Videos / Comics | No sort control although the server supports title and recent. (code) | In a 163-film library, newest is unreachable | High | One sort toggle in the header, remembered |
| B9 | Videos | 27 actor chips in one scrolling strip; the selected one can be off screen. (code) | You can't see or clear what is filtering the list | Medium | Selected actor moves to the front |
| B10 | Cards | One-line titles truncate real file names; duration is buried in the subtitle; watched films look the same as new ones. (seen) | Hard to tell films apart | Medium | Two lines, duration on the poster, a watched mark |
| B11 | Home, Library | The refresh spinner appears every time you return, because any load shows it. (code) | Screen jumps without a user action | Medium | Spinner only for a pull |
| B12 | Library | A failed rescan or failed next page is silent. (code) | Looks like the library just ends | High | Show the failure, with retry |
| B13 | Library | Rescan exists only as a hidden pull gesture, which the web can't perform. (code) | Undiscoverable | Medium | "Rescan library" in Settings as well; refresh button on web |
| B14 | Home | "Recently added" mixes 16:9 and 2:3 cards in one row. (seen) | Ragged row, different things in one list | Low | Separate videos and comics |
| B15 | Home film | The title sits on a solid strip that covers over a third of the picture, and there is no way to play it directly. (seen) | The feature hides itself | Medium | Scrim under the text; a Play button |
| B16 | Search | Actor names never match, though films are organised by actor. (code) | The most natural query returns "nothing" | High | People results above titles |
| B17 | Search | Blank until you type; long-press previews missing; no clear button on Android or web. (code) | Inconsistent, wasted screen | Medium | Browse by actor when empty; same card behaviour everywhere |

## Findings: Shorts, reader, account, web shell

| # | Component | Problem | Why it matters | Severity | Proposed solution |
|---|---|---|---|---|---|
| S1 | Shorts | Assumes it is visible on mount. Where tabs mount early (web), a clip with sound can play behind Home. (code) | Audio from nowhere | Critical | Start inactive until focused |
| S2 | Shorts | Opens with sound on. (code) | A private library playing aloud without being asked | High | Start muted; remember the choice while the app is open |
| R1 | Reader | No way to jump: page 90 is 89 swipes. (code) | Long comics are impractical | High | Page scrubber |
| R2 | Reader | Double-tap only zooms *out*. (code) | Opposite of the expected gesture | Medium | Toggle 2.5× and fit |
| R3 | Reader (web) | No keyboard paging. (code) | Swiping with a mouse | Medium | Arrows, Home/End, Esc |
| A1 | Login | "Next" on the keyboard doesn't move to the password; no way to see what you typed. (code) | Friction on first use | Medium | Focus chaining, show/hide |
| A2 | Settings | A switch is used to choose between two page directions; the screen title is the raw route name. (code) | Off/on doesn't map to sideways/down | Medium | Two-option control, proper title |
| W1 | Web tab bar | Floats over the page title, clips Search at phone width. (seen) | Navigation and heading unreadable | Critical (web) | Web-specific tabs: bottom bar on narrow, side rail on wide |
| W2 | Web session | Reloading signs you out. (seen) | Every refresh is a login | High (web) | Keep the token for the browser tab |
| W3 | Web layout | Two columns at any width; detail and forms stretch edge to edge. (code) | Posters half a metre wide on a desktop | High (web) | Columns from width; readable maximum widths |
| W4 | Web media | The browser can't send the session header for `<video>`, and the server (deliberately) doesn't accept tokens in URLs, so films get 401. (code) | No playback in a browser against the real server | High (web) | A server security decision, see "Not proposed" |

## Considered and not proposed

| Feature | Why not |
|---|---|
| Subtitle delay, size, position | `expo-video` doesn't expose them; faking them means writing a subtitle renderer |
| Quality selection | The server streams the original file (ADR 005); there is nothing to choose |
| Picture-in-picture | Needs a native build setting and changes the "pause in background" rule; can't be verified here |
| Brightness/volume swipe gestures | Conflict with seeking; hardware volume and Control Center already do it |
| Autoplay of the next film | Takes control away from the viewer; offered as a button |
| Context menus, drag and drop | Every action they would hold is one visible tap on the detail page |
| Cookie or URL tokens for web playback | Changes the server's documented security model; needs the owner's decision |

## Design direction

**The picture is the interface.** Chrome is neutral and recedes; the only strong colour is the accent,
and it means exactly one of: primary action, progress, current selection.

| Area | Rule |
|---|---|
| Colour | Existing tokens. New: `scrim` gradients and `badge` for text over pictures. Player, reader and Shorts are always dark |
| Type | The five existing roles. `largeTitle` only for tab titles |
| Spacing | 4-pt scale; 16 at the screen edge, 12 between cards, 24 between sections |
| Radius | `sm` badges, `md` cards, buttons and inputs, `lg` the Home film and panels, `pill` chips and round buttons. Nothing else |
| Shadows | None. Separation comes from surface colour, or a scrim over pictures |
| States | Pressed: 0.75 opacity. Hover (web): slight lift in brightness. Disabled: 0.5. Focus: visible ring. Busy: spinner replaces the label |
| Icons | One name per meaning in `Icon.tsx`; icon-only buttons always have a label |
| Motion | Only to explain a change (skip feedback, zoom); 150–250 ms; off with Reduce Motion |
| Glass | Only for controls floating over content, as today |
