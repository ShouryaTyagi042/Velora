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

- Settings, Watching: "Sound on Home's films" and "Sound on cards", both off by default. The film
  at the top of Home, Something to watch and Anime to watch also have speaker buttons. Only one
  thing is heard at a time: Home's films go ahead of any card, and among cards the first to start
  keeps it until it stops. Heard, a clip lowers other apps' sound instead of playing over it.
- Speaker buttons on an actor's, series' or tag's cover video, and on cards in a library's large
  layout. Pressed, it takes the sound from whatever has it; pressed again, it goes quiet. In a
  library only large cards are ever heard: grid and list cards stay silent, whatever the setting.
- Shorts: a film's short plays its clips one after another, start to end, instead of looping
  one; Watch from here opens the film where the clip showing is. A bar across the top shows which
  clip it is on and fills as it plays, as a comic short's does for its pages. The next and previous
  clips wait loaded in spare players under the one playing, so one runs into the next, and a swipe
  back lands, without loading. Swipe left or right for the next or the previous clip. Sound on or off carries from clip to clip.
- `GET /api/shorts`: a video item also has `clips`, every clip of its film in order, each with
  `url`, `startMs` and `durationMs`.
- Settings, Reading: "Covers in Shorts" starts each comic short with the comic's cover, before its
  pages from the start, middle and end, shuffled or not. Off by default, as before.
- Shorts: All, Videos, Anime and Comics along the top, to see one kind only; the choice is kept.
  Anime shows once there is some. Uses the `kind` that `/api/shorts` already takes.
- Comic shorts: "Pages" on the right shows other pages of the same comic, picked at random in the
  same shape, from its first, middle and last thirds. Comic pages aren't cut ahead of time as clips
  are, so any pick is there at once. Hidden for a comic short enough to be shown whole.
- Player: a back button beside Next. A few seconds into a film it starts it again; at its start it
  goes to the film before by the same actor, or the episode before. `p` on a keyboard.
- Cards show a heart and a bookmark in the top corner when the item is on Favourites or Watch later,
  and change the moment it is put on or taken off.
- An actor's or series' page: the button at the top right is now their own picture, in a 64-point
  circle (the icon was 22). It opens their profile: the picture large, how many videos or episodes,
  rows of what of theirs is on Favourites and on Watch later (last saved first, with how many), and
  "Change cover video", which the button used to do alone. `GET /api/media?actor=&list=&sort=saved`
  serves the rows; no server change.
- Libraries: once the bar with the layout button has scrolled away, the same button floats in the
  bottom corner, so Grid, Large or List can be changed without scrolling back up.
- **Sorting either way**, as in a music app's playlists: an arrow beside the sort turns it around,
  and choosing the sort already chosen does too. Videos, comics, an actor's or series' page,
  Favourites, Watch later, tags and the Actors tab. The direction of Videos and Comics is kept with
  their sort. "Longest first" is now Length, "Most videos" Videos, "Last saved" Recently saved.
- API: `GET /api/media` takes `order=asc|desc`, which turns any sort but `random` around, the id that
  breaks ties with it too, so pages follow on either way. Left out, the order is as before: titles A
  to Z, everything else newest, longest, latest or last saved first. No schema change.
- Reader: **motion** plays the pages by themselves, one every 1 to 4 seconds as set on a slider, with
  previous and next either side; it stops at the last page and waits while zoomed or scrubbing.
  Down is now one strip of pages as wide as the screen, touching, as in a PDF reader. The
  Sideways / Down button moved from the top bar to the row of motion controls.
- Comics: holding a comic shows its cover and 18 of its pages large over the screen, turning; Read
  opens it at the page showing. Comic cards turn their pages twice as fast. Cards, the held view
  and Shorts all pick their pages as a film's clips are picked: from the start, more from the
  middle, and from the end. A comic short shows 15 pages (was 6), one every 2 seconds.
- API: a comic short is 15 pages (was 6 in a row): a few from the start, more from the middle, a few
  from the end, the middle moved by the seed. Items of `/api/shorts` have `pages`, the number of each
  of `pageUrls`; `startPage` is the first of them.
- **Anime**, a section of its own, beside films. Files go in `<username>/anime/<series>/`, seasons in
  folders below that if you like, and are listed by series where films are listed by actor:
  - Home has an Anime row of series with a shuffle button, and "Anime to watch", a random episode
    with a button for another. The film at the top of Home, "Something to watch" and the rows of videos
    leave anime out.
  - The Actors tab has an Actors | Anime switch, shown once there is anime. A series has what an actor
    has: a page with its cover video playing, a picture, sorting, the letters down the side.
  - The player goes on to the next episode, across seasons; "Set as picture" stands for "Set as face".
  - Favourites, Watch later, tags and search have anime apart from videos, and "By series". Shorts and
    Continue watching have both.
  - API: `kind=anime`, and `kind=video,anime` for both, on `/api/media`, `/api/actors`, `/api/shorts`
    and `/api/shorts/actors`; `kind=video` means films only. Anime items are `kind: "video"` with
    `anime: true` and the series in `actors`.
  - An episode's shorts clips start at 15% of it instead of 10%, past the opening song; they still
    end by 85%. The long-press preview already starts at 15%.
  - Migration 0020 adds `anime` and `sort_title` to `media` and rebuilds the two title indexes on the
    latter. No row is removed. A library without an `anime` folder looks as before.
- Video details: "Set as cover", beside the actors, makes the video the one that plays on an actor's
  page. Their picture stays as it is: `keepPicture` in `PUT /api/actors/{name}/portrait`, `picture` in
  `GET /api/actors`. Migration 0019 adds one nullable column to `actor_portraits`.
- Player: a button locks the rotation the way the phone is held, and lets it go again. It holds for the
  next video too, and also shows when turning the picture by its own button has locked it.
- Player: an "i" at the top right offers the video's details and Home.
- **A cover video per tag.** A tag's page opens with it playing at the top, as an actor's does, and the
  button at the top right chooses it from the tag's videos; until then it is the newest item. The
  front tiles of the Tags tab play too. `PUT|DELETE /api/tags/{name}/cover`, `coverChosen` in
  `GET /api/tags`. Migration 0018 adds one nullable column to `tags` and changes no existing row.
- Choosing an actor's or a tag's video: hold one to watch it, then press "Set as cover" on it.
- **Set as face**: pause a video and press it to make that frame an actor's picture, everywhere they
  appear. The clips on their page still come from the video chosen there. `PUT|DELETE|GET
  /api/actors/{name}/face`, `faceVersion` in `GET /api/actors`. Migration 0017 adds the table
  `actor_faces` and touches nothing else; a cleared cache takes the pictures again.
- Favourites and Watch later can be sorted "By actor": a row for each.
- Pressing the picture at the top of an actor's page plays the video that is playing on it.
- Settings are behind the first letter of the signed-in user's name.
- Video details: the film's clips play over its picture, which now carries the title and a play button
  in place of the wide one below. Moving to the bin and the file's details (behind an "i") joined
  Favourite, Watch later and Tags in one row. "More to watch", below "More with", is a row of random
  videos with a button for others, playing once the page is scrolled to its end; `GET /api/media?sort=random` serves it. No schema change.
- **Favourites and Watch later**, for videos and comics: buttons on the details page and in Shorts,
  rows on Home, and a tab each at the top of Home. `PUT|DELETE /api/media/{id}/favorite` and
  `/watch-later`; media JSON has `favorite` and `watchLater`; `GET /api/media` takes
  `list=favorites|watch-later` and `sort=saved`.
- **Tags** on videos and comics, with a page per tag, a Tags tab on Home, and search that matches
  them. "Comedy" and "comedy" are one tag, and a tag goes away with its last item. `GET /api/tags`,
  `POST /api/media/{id}/tags`, `DELETE /api/media/{id}/tags/{name}`, `GET /api/media?tag=`.
- Adding an actor or a tag suggests the ones that exist as you type. A name nobody has asks before
  it is created.
- An actor's picture can be chosen from their videos' thumbnails (the button at the top right of
  their page), or left automatic. That video's clips play, silently, at the top of the page. `PUT|DELETE /api/actors/{name}/portrait`.
- Migration 0016, for the three above. It only adds: two nullable columns on `media`, and the tables
  `tags`, `media_tags` and `actor_portraits`. No existing row changes, and rescans leave it alone.
- Shorts has buttons down the right side: Favourite, Later, Tags, Sound, Details. Actors' names lead
  to their pages; `GET /api/shorts` items carry `actors`, `favorite` and `watchLater`.
- For libraries with many actors: "Find an actor" and a "Recently added" order on the Actors tab, and
  Search offers the twenty with the most videos rather than all of them.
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
- Home opens with a random film clip playing silently across the top of the screen, fading into the
  page, its title over it; tap it for the film, pull to refresh for another one. Scrolling down
  brings in the Velora bar. With Reduce Motion on it stays a still.
- "Explore actors" on Home plays: the three front cards show a silent clip of that actor and every
  few seconds fade to one from another of their films; scrolling the row starts the next ones.
  The Actors tab does the same. Reduce Motion keeps the portraits still.
- "Explore actors" shows ten actors at random, with a button to show others.
- **Actors is a tab**, in place of Videos: everyone, one to a row. Down its right edge runs a wheel
  of letters: while a finger is on it the cards shrink into a list of names that follows the letter,
  and on letting go they grow back at that letter. It is there when sorted by name. All videos are a
  page now, from "All videos" on Actors and on Home; `/videos` and `/actors` lead where they did.
- **Every row and list plays when you scroll it**: Continue watching, Recently added, actors, All
  videos, actor pages, "More with", Search. The front three cards show silent clips of their film;
  comics turn through their first pages. Only one list on a screen plays: scrolling a row starts it
  and stops the rest, and scrolling the page hands over to the row in view. Off with Reduce Motion.
- "Something to watch" on Home, below the new videos: a second random film, never the one at the top,
  playing silently while it is in view, with a button for another.
- "Recently added actors" on Home: the ten whose first film was added last. `GET /api/actors` returns
  `addedAt` for it. No schema change.
- In the Large layout and on the Actors tab, the title or name is on the picture, not under it.
- Shorts has a shuffle button: a new random order, from the top.
- Media JSON has `video.clipCount`, how many shorts are cut from the current file. No schema change.
- `GET /api/shorts/actors`: per actor, the middle clip of up to six of their films, picked anew on
  every request. No schema change.
- Layouts for Videos, Comics and actor pages: Grid (two to a row on a phone), Large (one to a row)
  and List (a title beside a small picture). Remembered, separately for videos and
  comics.
- Player: rotates to landscape with its own controls, a new scrubber, double-tap to skip, playback
  speed, subtitle and audio track choice, an end card and a Next button (same actor, title order).
  In a browser: keyboard shortcuts, volume and full screen.
- Start over and Mark watched on the details page, and a row of more films with the same actor.
- **Actors have pages.** Home opens with "Explore actors", a row of portraits; each leads to that
  actor's page (all their films, total running time, sorting). "See all" lists everyone. Portraits
  are frames from the actor's own films; someone with no usable frame gets their initials.
- `GET /api/actors` also returns `durationMs` and `portrait` (`{mediaId, version}`, absent when no
  film of theirs has a thumbnail). `GET /api/media` accepts `sort=duration` and `sort=played`,
  returns `total` with the first page, and `q` matches actor names as well as titles. All additive;
  no schema change.
- Sort Videos by newest, title, length or recently watched, and Comics likewise; the choice is
  remembered.
- Search matches actors and their films, and shows actors, new videos and comics before you type.
- Reader: a page scrubber, double-tap to zoom in, and arrow keys in a browser.
- Rescan library in Settings.
- **Seek thumbnails.** Dragging the player's seek bar shows the film at that point. The server
  makes one sheet of up to 100 frames per film in the background (`GET /api/media/{id}/storyboard`,
  `video.storyboard`, migration 0014). Films already in the library get theirs after the next start.
- **Bin.** "Move to bin" on a video's page hides it everywhere; Settings → Bin restores it or
  deletes its file from the server for good, one at a time or all at once (`/api/bin`, migration
  0015). Videos only. Deleting needs write access to the media folder: the systemd unit in
  `deploy/` keeps it read-only, and `deploy/setup.md` says how to allow it.

### Changed

- A video's details page lists its actors, or its series, in one row that scrolls sideways,
  instead of wrapping them onto several lines.
- Buttons give a little under the finger and spring back. Shuffle and refresh icons turn once
  around on a press, and play, pause and other icons that change zoom in. Still when Reduce Motion
  is on.
- Favourite fills its heart from the middle, grows and throws out a ring; Watch later fills its
  bookmark from the top while it shakes. A saved badge on a card springs in when it is added.
  Still when Reduce Motion is on.
- Ticks: a chosen row in a sheet or list shows a filled, circled tick that springs in, and a box to
  tick (tags, names) shows an empty circle until it is ticked. The small ticks on pictures are bold.
- Tabs: the line under the current tab slides to the next one. On Home it also slides between For
  you, Favourites, Watch later and Tags, and the page comes in from the side its tab is on.
- Favourites and Watch later: the count of each kind sits in a pill beside "Videos", "Anime" or
  "Comics" instead of reading as part of the name ("Videos 5"). Counts of 1,000 or more are short
  (1.2k).
- Actors tab: the list is sorted and cut into letters once per change of actors, search or order,
  not on every render, and the letter keys are worked out once per actor rather than per
  comparison. Same order as before.
- Sorting by title counts numbers: "Episode 2" comes before "Episode 10". It takes effect with the
  first scan, which runs when the server starts.
- Second app redesign, around actors: charcoal palette, Instrument Sans (bundled, OFL), no pill
  filters. The actor filter on Videos is gone; `/videos?actor=X` now opens `/actor/X`. Reasons are
  in `UI_UX_CHANGELOG.md`.
- First app redesign; every change and its reason is in `UI_UX_CHANGELOG.md`, the findings behind it in
  `UI_UX_AUDIT.md`. The ones you will notice: Continue cards resume at once instead of opening
  details, Shorts start muted, and only leaving the app pauses a film (Control Center doesn't).
- The browser build has its own navigation (bottom bar, or a side rail on wide windows) and stays
  signed in when reloaded, for that tab only.
- Removed the `@react-native-community/slider` dependency.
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

- The film at the top of Home, Something to watch and Anime to watch turn through the film's
  clips, as the smaller cards do, instead of looping one clip.
- The layout button (grid, large, list) could vanish after a change of layout: its new icon
  zoomed in from nothing with an animation that doesn't always run in a list's header. Changing
  icons, ticks and card badges now spring from a smaller size that rests at full, so they show
  whether or not the animation runs.
- Favourite and Watch later no longer blur as they grow on a press: the icons are drawn at the
  largest size they reach and shown smaller, not stretched past the size they were drawn at.
- Lists that load a page at a time (a library, an actor's or series' page) no longer shrink back to
  their first page when you come back from the player and that page has changed, for example
  because what you just watched moved up under "Recently played". The reload fetches as many rows
  as were on screen, 200 at a time.
- Home: Favourites, Watch later, Favourite comics and Read later each ask the server for their
  own kind. They shared one page of the 24 most recently saved, so after 24 saved videos the comic
  rows came up short or vanished.
- Reader: swiping turned no pages, sideways or down. Each page's drag, there to move a zoomed page,
  took every swipe; it now listens only while zoomed.
- Home: showing another film, at the top or under "Something to watch", stood still on a picture before
  it played. The film before now plays on until the new one moves, and one fades into the other.
- iPhone, sideways: the player's controls could end up under the notch. The player now measures the
  safe area itself instead of taking it from the upright page underneath.
- iOS 26: All videos started underneath the header, and so did a tag's page. All videos now begins
  below it; a tag's page has no header any more.
- Long titles on a video's page stop after two lines; File details has the whole title.
- iPhone: the tab bar covered the last row on Home, Videos, Comics and Search. Those pages now end
  above it.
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
