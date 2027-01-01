# Velora UI/UX changelog

Date: 2026-12-30. What changed in `mobile/` and why. Finding numbers refer to
[UI_UX_AUDIT.md](UI_UX_AUDIT.md).

## After trying it on an iPhone

Where it disagrees with the sections below, this one is current.

| Change | Why |
|---|---|
| The previous clip in Shorts waits loaded too | Swiping back paused to load while swiping on didn't |
| A film's clips in Shorts join without a pause (the next waits loaded underneath), and swipe sideways to move between them | A pause at each join made one film feel like several; up and down is already the next short, so across is the next part |
| A film's short goes on through its clips, with a bar across the top that fills as each plays | One clip over and over looked stuck; the bar says how much is left, as comic shorts' pages do |
| Speaker button on an actor's cover video and on large library cards; grid and list cards never heard | Sound you chose for one thing, where a card is big enough to be watched; a grid of small cards out loud would be noise |
| Sound for Home's films (speaker buttons on the top film and the big cards, and a setting) and for cards (a setting), off by default; one thing heard at a time, Home's films ahead of cards | Sometimes you want to hear what's playing, but never by surprise; several at once would be noise, and a speaker you tap has to win |
| Home's top film and big cards turn through the film's clips | Looping one clip looked stuck, unlike the smaller cards |
| Actors and series on a video's page sit in one row that scrolls sideways, running to the screen's edges | Wrapped like tags they piled up and pushed the rest of the page down; a name cut off at the edge shows there's more |
| Heart and bookmark drawn at their largest size and shown smaller | Stretched past the size they were drawn at, they blurred as they grew |
| Changing icons spring from smaller instead of zooming in from nothing | The layout button's icon could stay at nothing after a change of layout |
| Buttons give under the finger and spring back | A press is felt before what it starts has happened |
| Favourite: the heart fills from its middle, grows and sends out a ring. Watch later: the bookmark fills top-down and shakes | Each gesture says what was done, so the change of icon isn't missed |
| Shuffle turns once around when pressed; play/pause and other changing icons zoom in | The new pick reads as rolled, and the new state as new |
| Chosen rows show a filled, circled tick that springs in; boxes to tick show an empty circle | A thin tick was easy to miss, and a list of boxes didn't look tickable |
| The line under the current tab slides to the next; Home's pages come in from their tab's side | The place you went to is where the line went |
| Counts in pills beside Videos, Anime, Comics | "Videos 5" read as the tab's name |
| Coming back from the player keeps a long list as long as it was | It fell back to one page when the first page had changed, and the scroll position with it |
| Home's comic rows (Favourite comics, Read later) fill even with many saved videos | They shared one page of 24 with the video rows |
| Tab pages end above the tab bar | It covered the last row: iOS only makes room by itself when a list is the first thing on the page |
| The random film fills the top two thirds of Home and fades into the page, as an actor's picture does on theirs | The top was an empty title bar, and the film sat third |
| Velora bar appears once you have scrolled; over the film there are only the buttons | Room for the picture |
| Home order: film, actors, Continue watching, new videos, Continue reading, new comics | Follows from the film moving up |
| Actor cards on Home play the middle clip of a film and fade to another every 6 to 10 seconds | Asked for. Only the three front cards play, and nothing plays on another tab or with Reduce Motion |
| Every other row and list plays the same way once scrolled, one list at a time; comics turn their pages. The film at the top pauses meanwhile | Asked for. One list at a time keeps it calm, and keeps the number of videos a phone decodes low |
| Shuffle button on Shorts | Asked for |
| Something to watch: a second random film, on a card below the new videos | Asked for: it had gone when the film moved to the top |
| Recently added actors, a row on Home after the new videos | Asked for |
| Large cards say their title on the picture, over a short scrim | Asked for. Nothing under the picture, so more of the next one shows |
| Actors tab in place of Videos: one actor to a row, playing the same way. All videos are a page, linked from Actors and Home | Asked for. The list of videos is still one press away |
| Wheel of letters at its right edge: held, the cards become a list of names; let go, they come back at that letter | Asked for. Only letters somebody has; hidden when sorted by most videos, where letters lead nowhere |
| Explore actors shows ten at random, with a shuffle button; pulling to refresh shuffles too | Asked for |
| Home's bar has tabs, For you, Favourites, Watch later and Tags, in place of the name Velora | Asked for. The name told you nothing; the tabs fit in its place |
| Favourites and Watch later rows on Home, comics in rows of their own | Asked for. A row is there only when it has something in it |
| Details: Favourite, Watch later and Tags are icons with a word under each, below Play | Asked for. The word is what makes a bookmark and a heart unmistakable |
| A video's page opens with its clips playing, title and a round play button on the picture; the picture is the shape of an actor's and fades into the page the same way | Asked for. The wide Play button below it is gone. Pressing the picture plays too |
| "Set as face" at the top right of a paused video, then who it is; it stays open for a second person | Asked for. Only while paused, when there is a frame to look at. An actor's picture and the video that plays on their page are now two choices |
| Favourites and Watch later: "By actor" among the sort orders gives a row per actor, most videos first | Asked for. In the menu already there, since the bar has no room for another control |
| Settings button: the first letter of who is signed in | Asked for. The gear returns while the name isn't known (offline) |
| Titles on a video's picture are cut after two lines | Asked for. The whole title is in File details |
| File details and Bin are in the row of actions, File behind an "i" that opens a sheet | Asked for. The bin asks nothing first, since it can be undone on the spot |
| More to watch: a row of random videos under More with, which it repeats only when there is little else | Asked for |
| Shorts: the same actions down the right side, with sound and details; actors' names open their page | Asked for. In thumb reach, clear of the title |
| Actors and tags are added in one sheet: type, pick a match, or confirm a new name | Asked for. The confirmation is there so a typo does not become a second actor |
| Picture button on an actor's page: choose which of their videos stands for them | Asked for. Automatic stays the default and can be had back |
| The top of an actor's page plays the clips of that video; once half of it has scrolled away the cards below play instead | Asked for. One at a time, as everywhere |
| Choosing that video: hold one to watch it in place, with "Set as cover" on it while it plays. A press still takes it at once | Asked for. A thumbnail says little about a video |
| A tag's page opens like an actor's, with its cover video playing and a button to choose it; the front tiles on the Tags tab play | Asked for. There is no still picture to choose for a tag, and its tile looks as it did |
| The player measures the safe area itself, so its controls keep clear of the notch sideways | Reported. Needs checking on an iPhone |
| "Set as cover" beside the actors on a video's page, then who it is for | Asked for. The same list as "Set as face", since a video can have several people. Only what plays changes, not their picture |
| Player: lock the rotation, next to the button that turns it. That button locks it too, and the lock shows it | Asked for. Before, there was no way back to following the phone after turning the picture |
| Player: "i" at the top right, then Video details or Home | Asked for. Details takes the player's place, so Back doesn't lead into the player again |
| Shuffling a film on Home keeps the old one, and its title, until the new one moves; the button is dimmed meanwhile | Reported: the picture froze first |
| Anime: a row of series on Home with a shuffle button, and an "Anime to watch" card of its own | Asked for. Neither the film at the top nor "Something to watch" picks anime |
| The anime library is the Actors tab's second half, behind an Actors / Anime switch that only shows when there is anime | An iPhone's tab bar holds five and all are taken; the two libraries work the same |
| A series' page starts in episode order; cards of episodes name their series | "Episode 1" alone says nothing |
| Comic cards turn their pages twice as fast, every 1.8 seconds with a shorter fade | Asked for |
| Comics everywhere show pages the way films show clips: a few from the start, more from the middle, a few from the end. Shorts show 15 pages (was 6), one every 2 seconds; holding a comic shows its cover and 18 pages (was 12); cards its cover and 6 | Asked for. Six pages in a row from one place said little about the comic |
| Holding a comic opens its first twelve pages large over the screen, turning every 1.5 seconds; Read opens it at the page showing, a tap anywhere closes it | Asked for. Comics had nothing to hold for; films have their montage |
| Reader: swiping turns pages again, sideways and down | Reported. Each page's drag for moving a zoomed page took every swipe, zoomed or not; it now only listens while zoomed |
| Reader, Down: pages run on as one strip, each as wide as the screen, with the page above and below touching it, like a PDF reader | Asked for. One page to a screen left black bands above and below |
| Reader: motion, a Play button that turns a page every 1 to 4 seconds, set on a slider beside it by half seconds, with previous and next either side. It stops at the last page, and waits while zoomed or scrubbing | Asked for |
| Reader: Sideways / Down moved from the top bar to the start of the motion row | Asked for |
| Sorting can be turned around, as in a music app's playlists: an arrow beside the sort turns it, and in the sheet choosing the sort already chosen does too. The sheet says which way it runs (A to Z, Newest first, Shortest first…). Videos, comics, an actor's page, Favourites / Watch later, tags and the Actors tab | Asked for. "Longest first" is now Length, "Most videos" Videos, "Last saved" Recently saved, since either way is now possible. The wheel of letters shows only for names A to Z |
| Libraries: once the bar with the layout button has scrolled away, the same button floats in the bottom corner | Asked for. A long list no longer needs scrolling back up to change Grid, Large or List. All videos keeps its bar on top, so it needs none |
| Player: back button beside Next, as a music player's: starts the film again a few seconds in, goes to the one before at its start | Asked for. There was a way forward through an actor's films or a series, and none back |
| Cards: a heart and a bookmark in the top corner for Favourites and Watch later | Asked for. Whether something was saved was only on its details page |
| Actor and series pages: the button at the top right is the actor's picture, 64 pt in a ring, and opens their profile: picture, count, Favourites and Watch later rows of their items, and Change cover video | Asked for. A sheet, not more rows on the page: the page stays their whole list, and what is saved of theirs is one press away from wherever it is scrolled to, since the button stays in the corner. Tag pages keep the icon, having no picture of their own |
| Shorts: All / Videos / Anime / Comics along the top over a short scrim, kept between visits; comics' page bars moved below them | Asked for. Anime only once there is some, so an empty choice isn't offered |
| Comic shorts: a Pages button on the rail picks other pages of the comic at random, still a run from each third | Asked for. Pages, unlike clips, aren't made ahead, so a new pick costs only loading two pages |
| Settings, Reading: Covers in Shorts, off by default, puts the comic's cover first in its short | Asked for. An option, since the cover is also the card everywhere else; shuffled pages keep it first |
| Over a hundred actors: a find field on Actors, a Recently added order, twenty at most on Search | A wheel finds a letter, not a name, and a row of a hundred cards is never scrolled to its end |
| Layout button beside sorting: Grid, Large, List | Asked for: two to a row, one to a row, titles with small pictures |

Checked in a browser at 390 x 844 (dark, Home also light) and 1440 x 900. **The tab bar fix can only
be seen on an iPhone and has not been.**

## Second redesign: actors first

Same date, second brief. Where it disagrees with the sections below, this one is current. Findings
are the A numbers in the audit.

| Change | Why |
|---|---|
| "Explore actors" is the first thing on Home: upright portraits, name, film count | A1 |
| `/actor/<name>`: portrait, name, count, running time, sorting, a grid of their films | A1 |
| `/actors`: everyone, by name or by number of films | A1 |
| Actors on a film's page are portraits that lead to theirs; search results do the same | A1 |
| Portraits are frames from the actor's own films (fewest actors in it first, then oldest). No frame: initials | A2 |
| Pill filters removed; sorting is one line of text that opens a sheet | A3 |
| Four sorts, and the count beside the heading | A3 |
| Watched films are dimmed with a tick, part-watched ones show a bar and the time left | A4 |
| Comics: Continue reading first, upright covers, the page you are on, or "Read" | A5 |
| Search before typing: actors, new videos, comics | A6 |
| Film page: picture, Play, actors, related; file facts are small, "Move to bin" is last | A7 |
| Shorts: the title opens the film, a visible sound button, arrow keys and buttons on a computer | A8 |
| Bin: worded Restore and Delete, a confirmation naming the film | A9 |
| Our own sheets and dialogs instead of the browser's | A9 |

**Design system.** Charcoal (`#101114`) rather than black, one periwinkle accent kept for progress,
the current choice and links, white primary buttons. Instrument Sans in three weights and eight
roles. Pictures have small corners (5), portraits and buttons 8; films are flat 16:9, people upright
3:4, comics upright 2:3, so the shape says what a thing is. The play mark sits in a corner, off faces.

**Kept.** Everything in the sections below except the actor filter row (B9), which the actor pages
replace; old links to it redirect.

**Found while checking.** Going back to Shorts from a film lost your place (browser): fixed. The
player's controls overflowed at 390 px in a browser: the volume slider now needs a wider window.

**Checked** in a browser with an invented library, at 390 x 844, 844 x 390 and 1440 x 900, dark, with
the main screens also in light. **Not checked on a real phone.**

## Player (rebuilt around the same `expo-video` engine and progress sync)

| Change | Why |
|---|---|
| The player, and only the player, rotates. A button turns the picture (full screen in a browser) and keeps our controls | P1 |
| New scrubber: tap or drag anywhere, downloaded part shown, time above the thumb | P5 |
| Double-tap left or right to skip 10 s; more taps add up, with "+20 s" on screen | P6 |
| Playback options: speed, and subtitles and audio tracks when the file has them. A sheet when upright, a side panel in landscape | P7 |
| Speed and volume carry over to the next film | Second pass |
| End card: next film by the same actor, or watch again. Nothing starts by itself | P3 |
| "Next" button, in title order within the actor, skipping damaged files | P3 |
| Only going to the background pauses, not Control Center or a banner | P4 |
| Errors say what to do in plain words; "Try again" resumes where it stopped | P10 |
| Title and actor come from the server; Close always leads somewhere | P11 |
| Tap the total time for the time left | P12 |
| Buffering replaces the play symbol | P9 |
| A light veil under the controls, so white icons read on a bright scene | Second pass |
| Browser: picture fits the window; Space/K, J/L, arrows, M, F, N, 0–9, Esc; mouse shows controls; click pauses; double-click is full screen; volume slider | P2, P8 |

## Finding something to watch

| Change | Why |
|---|---|
| Continue cards go straight back into the film or comic; details are on a small button | B1 |
| Details page: Play first, then Start over and Mark watched. Position is re-read on return | B2–B5 |
| Damaged files can't be played, and say why | B6 |
| "More with …" row on the details page | B7 |
| Sort by A–Z or newest, remembered | B8 |
| The selected actor moves to the front of the filter row | B9 |
| Cards: two-line titles, duration on the poster, a mark on watched films, progress bar | B10 |
| Refresh spinner only when you asked; failed scans and failed pages are shown, with retry | B11, B12 |
| Rescan is also in Settings, and a button in the browser | B13 |
| Home: separate rows for videos and comics; the film has a scrim and its own Play button | B14, B15 |
| Search finds actors, groups results, and offers actors before you type | B16, B17 |

## Shorts, reader, account

| Change | Why |
|---|---|
| Shorts start muted, and stay silent until the tab is open | S1, S2 |
| Reader: page scrubber, double-tap zooms in and out, keyboard paging in a browser | R1–R3 |
| Sign-in: Next moves to the password, show/hide password, focus drawn around the whole field | A1 |
| Settings: grouped, a two-way choice for page direction, a real title | A2 |

## Browser build

| Change | Why |
|---|---|
| Its own navigation: bottom bar on narrow windows, side rail from 900 px | W1 |
| Reloading keeps you signed in, for that browser tab only | W2 |
| Columns follow the width; forms and details have a maximum width | W3 |
| Page title, matching scrollbars, no white flash, focus ring, hover lift (`+html.tsx`) | Second pass |

## Design system

- Icons in the browser are now Material Symbols, as on Android. They were mixed Unicode glyphs and
  emoji, and several different actions looked the same.
- New shared parts: `Scrubber`, `IconButton`, `Chip`, `MediaRow`, `Notice`; `Button` has three
  variants (primary, secondary, quiet). `theme/layout.ts` holds the width rules.
- New tokens: `scrim`, `maxWidth`. Existing colours, type, spacing and radii are unchanged.
- One dependency removed (`@react-native-community/slider`), none added.

## Found by the second pass

These were wrong **after** the first round, and only showed when the app was used:

| Problem | Fix |
|---|---|
| In a browser, Play opened a paused film | `play()` ran before the video element existed; it now runs once it does |
| In a browser, long-press previews showed a still, for the same reason | Same fix, plus a wait for the previous card's late pause |
| The next short played unseen, with sound once unmuted | The pool now stops whatever isn't in view when it finishes loading |
| An empty decoder message was drawn as bare text, which crashes React Native on a phone | Strict checks before drawing text |
| Play button inside the Home film's button: invalid, and unreachable by keyboard | They are now side by side |
| Selected, checked, disabled and slider values weren't announced in browsers | `aria-*` properties, which every platform reads |
| Tab did nothing when the controls were hidden | Tab brings them back |
| Reloading Settings or a details page left no way back | Home is placed behind it |
| The end card dimmed the Close button | The bars are drawn above it |

## Added after the redesign

| Change | Notes |
|---|---|
| Seek thumbnails: the frame and its time above the finger while dragging | The play buttons step aside. Without a sheet, the time alone, as before |
| Move to bin, on a video's page | No question asked, because Undo is right there |
| Bin, in Settings | Restore or delete, one or all. Deleting names the video and the space it frees, and asks first |

## Validation

Run against an isolated demo library in a browser. The user's own library wasn't touched.

- **Checks:** typecheck, lint and formatting pass. Release bundles build for iOS, Android and web.
- **Used at 390×844:** sign-in (right and wrong password, sign-out), Home, Videos, Search, details,
  player, reader, Shorts, Settings with a rescan. **844×390:** Home previews, player with options.
  **768×1024:** the four browsing tabs, for overflow only. **1280×800:** Home, Videos, player and end card.
- **Themes:** dark for most screens; Settings, Shorts and sign-in in light.
- **Player:** resume, scrub, triple-tap skip, all shortcuts except Up, J, L and N, speed,
  next, end card, damaged file, auto-hide, keyboard focus, full screen.
- **Console:** no errors from the app after the fixes above.

## Remaining

Velora is a phone app; the browser build is only used for testing.

1. **Nothing native has been run.** There is no iOS simulator or phone on this machine. Check on a
   phone: rotation, haptics, double-tap, pinch and double-tap zoom, subtitle and audio tracks,
   VoiceOver, Control Center not pausing.
2. "Next" follows title order, so `Part 10` comes before `Part 2` unless files are zero-padded.
3. No picture-in-picture. The reasons are in the audit.

Browser only, and not planned: films get 401 from the real server (the browser can't send the sign-in
header for video), and subtitles and audio tracks can't be chosen.
