# Press Pause

iPhone-first video game journal and backlog tracker. The owner is Mitch, who develops on Windows and tests on an iPhone.

## Read first

- `docs/BRIEF.md` is the product brief and the only record of task status. Read sections 1 to 5 before coding.
- `docs/PLAN.md` has the build order and the open decisions.
- `docs/research/COMPETITORS.md` covers similar apps. Read it before building a feature they already have, and add what you learn. Never say an app was tested when only its website was read.
- `docs/research/SOURCES.md` is the current list of references, grouped by topic with task IDs. Check it when starting a task. `SUPPLIED-RESEARCH.md` is the older, longer ChatGPT version. The brief and plan win where they differ.

## Current milestone

M1, essentials. All of M0 and M1 is built. Mitch checked most of it on the iPhone on 2026-12-23, and the brief says what is still open. Build 71 has all of it, with M2-26, M2-29, M2-30, M2-61, M2-62, M2-63, M3-34, M3-35, M3-36 and M3-40, so migrations 1 to 19 have shipped. The next task is the first open one in M2. Mitch wants few, large builds, not small steps to test. Test everything you can first.

## Run and test

- `npm ci` installs. `npm run check` runs the type check, linter and tests.
- `.github/workflows/tests.yml` runs the same checks for the app and the server on every pull request. Keep its job name, `Tests`, because auto-merge waits for it.
- `npm start` serves the app to Expo Go on the iPhone. Mitch double-clicks `start-windows.cmd` instead.
- `npm run web` opens a browser preview. It is for quick checks and never counts as an iPhone test.
- `.github/workflows/iphone-build.yml` makes the unsigned IPA Mitch sideloads. It runs only by hand or from a `build-ipa` or `simulator-check` label, so it never builds without being asked. Mac runners are free while the repo is public. `publish-ipa` then puts the newest build in a draft release, which only people with write access see, and needs no Mac. Mitch decides what goes on the public Releases page.
- `.github/workflows/simulator-tour.yml` taps through the app on an iPhone Duo simulator with `scripts/tour.py`, and prints its screens in the log. Start it with the `simulator-tour` label. Add a check there when a feature needs something only iOS has. It never counts as a check on Mitch's iPhone.
- Never change `bundleIdentifier` in `app.json`. An app with a new ID starts with an empty journal.
- Add packages with `npx expo install` so they match the SDK. Expo Go only runs native modules it already includes.
- Expo changes a lot between versions. Check https://docs.expo.dev/versions/v58.0.0/ before using an Expo API.

## Code map

- `src/app` screens and routes, `src/components` shared controls, `src/theme` looks and spacing.
- `src/domain` rules with no React or database in them.
- `src/storage` SQLite. Every write goes through `Database.transaction`. Add a new migration at the end of the list and never edit one that has shipped.
- `server` is the small web service that looks games up in IGDB. It has its own packages and `npm run check`. `docs/GAME-LOOKUP.md` has its answer format, limits and setup. The app must work without it.
- `src/state` connects screens to the journal and refreshes them after each save.

## Decisions so far

- React Native, Expo, strict TypeScript and SQLite.
- Match the Expo SDK to the version Expo Go supports on the App Store, so M0 runs on the iPhone for free. See `docs/PLAN.md`.
- An iPhone opens the project only when Expo Go and the PC are signed in to the same free Expo account.
- `slug` in `app.json` and `journal.db` decide where notes are stored. Changing either starts an empty journal.
- Expo Go cannot cold start offline. `docs/TESTING.md` says what can be tested where.
- Theme colors in the app are in `src/theme/palettes.ts`, fonts and shapes in `style.ts`. Notes and lists use Fusion Pixel, at 16 or 20 only, or IBM Plex Mono when `easyText` is on. Take text sizes from `useTheme().type`. Saved theme IDs never change.
- Layouts come from `src/theme/layout.ts`, which measures the space available. Never check for a device model or hard-code a screen size. iPhone Duo can change size while the app runs, so change styles rather than swapping screens.
- On iPhone Duo the tabs sit in the strip that holds the clock, when iOS puts the clock at the side. Tabs are `TopTabs` because those can be swiped, and `tab-bar.tsx` places itself outside the pager. Both kinds of tabs are a `TabBox`. `StripBack` is the Back button at the end of the strip, and `BackLink` puts itself there on pushed pages.
- `besideFor` in `layout.ts` says when the library fits beside a game. `BesideList` then gives the page less room, so use `usePageSize`, never the window, for anything drawn on a game's page.
- Set the status bar with the Stack option `statusBarStyle`. The `StatusBar` component is ignored on iPhone.
- Notes, to-dos and discoveries are all rows in `entries`. `original_text` never changes. Finishing one never finishes a linked one.
- Places are a tree in `places`. Typed text such as "Castle > East Hall" finds or makes them. People and groups are both rows in `people`, and leaving a group closes the membership instead of deleting it.
- Percentages are stored in tenths and stars in halves, both on `library_entries`. Empty means unknown, never 0.
- `tests/scenarios.test.tsx` runs cases A to F of the brief's section 7. `tests/journey.test.tsx` runs the whole journey through the real screens. Extend it when a feature joins that journey.
- The timer saves start and end times in `plays` and never runs in the background. A stopping point that claims a session holds its minutes from then on. See `src/domain/play-time.ts`. A session is a row in `sittings`, from Let's play! to I'm done. Pausing never ends it, and each game can have one open. Its goals are to-dos, linked in `sitting_goals`, and show at the top of the Journal box. One button goes Let's play!, Press Pause, Unpause, with I'm done beside it, in `session-button.tsx`. The words are Mitch's and live in `session-words.ts`. Let's play! always opens the recap and goals first. The timer only shows the time. Only its small icon has the Playing or On hold color, flat with no glow, its strip the theme's own. `AboveSessionBar` puts the running game's bar under every page but its own and modals. The note at the end can be skipped, so a session can be only a time, and the recap uses the newest one with words. No notes writes `nothingNew`, and the recap then adds that line above the last real note instead of replacing it. I'm done first offers No notes and Session notes at one size, because Mitch wants nobody overwhelmed. The notes ask only what happened (`notes`) and what's next, and a game's extra questions only if they were answered last time, in `session-questions.ts`. On a game's page the recap is the `stops` part, a box that opens in place.
- Photos are base64 JPEG rows in `pictures`, so they save and back up with everything else. `games.cover` and `games.banner` hold a code such as `photo:<id>@x,y,zoom`. See `src/domain/picture.ts`. Never fetch search results in the app: "Search web" opens a browser, and the player copies and pastes.
- Codes, Items, Mysteries, Powers and Puzzles are groups of `discovery_type`, listed in `src/domain/finds.ts`. Add a section there. Filing a new discovery as a place or character makes one of those instead. Each is a tab on the game's page. `src/domain/tabs.ts` has the order, which genre starts with which, and the player's choices in `library_entries.tabs`. They sit in the clock strip, or in a row that stays on top. The design is in `src/components/game-tabs.tsx`.
- A step of a checklist is an entry with a `parent_id`, one level deep. A reminder at a count fires once, keeps `reached_at` so it never repeats, and adds a pinned to-do. `putBack` undoes all of it.
- Collections, Up next (`queue_position`) and priority are three separate things. More than one copy of a game is more rows in `editions`.
- `src/storage/search.ts` lists what can be found and `src/domain/search.ts` matches it. Add new kinds of text there.
- `photos` rows point at `pictures` and say who or what they are about. A portrait is a picture code on `people`. Pictures nothing uses go when the app starts, so every new place that uses one must be added to `unusedPicture` and `readStored`. Lists use `usePhoto(code, 'small')`.
- Boxes on Home and the game page sit in `Box`, so holding one opens its menu. Home's order is `homeBoxes` in settings, read by `src/domain/boxes.ts`, and closed ones are in `closedBoxes`. Every action behind a hold needs a VoiceOver action too. Rows inside use `useHold`, or holding one opens the row.
- Shakes, pops and buzzes are in `src/components/feel.tsx` and `src/state/feel.ts`. Every new hold uses `useHeld`. They follow Reduce Motion, and the buzz has its own switch in More.
- `useJournalQuery` with a `key` keeps its last answer until the next save, so a page opens filled in. Leave the key out for anything that depends on the time, on what is hidden, or on `quietTransaction`. Ticks use `useEarly`, which shows them before the save is done, and `useLingering`, which keeps a finished line a moment. Menus open in short jumps with `Arrive`.
- Title bars have minimize and maximize, in `window-buttons.tsx`. Minimize is `closedBoxes`. Maximize is never saved, and `useKeptPlace` puts the page back where it was. Closed shelves are `library.<state>` in `closedBoxes`. Things that open and shut use `Snap`.
- A cover whose shape is far from the frame shows whole on a blurred copy. `showsWhole` in `picture.ts` decides, and the player's Fit or Fill is a fourth part of the picture code.
- What a discovery needs, its stage, clues and solution are columns on `entries`, read by `src/domain/clues.ts`. Linked items use `entry_discoveries`. A theory is always labeled as one, also in the recap and out loud.
- Tabs the player makes are rows in `own_tabs`, and an entry in one has a `tab_id`. Their emoji are drawn from `assets/pixel-emoji`, in the theme's color.
- Library shelves are one per play state. The glow is `theme.status` in `palettes.ts` and the one exception to no gradients. The game page shows a Banner, Backdrop or Both, set in More.
- A game's page can take its colors from the cover, off by default (`pageColors` in settings, `library_entries.page_colors` for one game). `src/theme/cover-colors.ts` has the rules, and `InPageColors` wraps every route under `/game/[id]`. A photo's two colors are kept in `pictures.colors` and left out of backups, because they can be read again.
- Parts of the game page's Journal tab can be hidden or moved, for all games (`gameSections` in settings) or one (`library_entries.sections`). Both are read by `src/domain/sections.ts`. Add new parts there.
- A map is a row in `maps` with a picture in `pictures`, saved at up to 2,400 pixels. A pin is a row in `pins`, at 0 to 1 across and down the picture, and points at one place, entry or person. It holds no text of its own. Maps show in the `MapsBox` at the top of the Places tab, not in a tab of their own. The picture keeps one layout size and only its transform changes, or the iPhone decodes it again while pinching. `src/domain/map.ts` has the math.
- What two characters or groups are to each other is a row in `connections`, with its proof in `connection_entries`. `board_cards` only says who is on the board and where, so taking a card off never deletes a connection. `src/domain/board.ts` has the math and `connection.ts` the words. The list at `/game/[id]/connections` has to do everything the board does. `connections.list` leaves out both ends of a hidden one, and draws none for someone whose `connections` part is hidden, whoever is on the other end. Undo and Redo there are in `src/state/board-history.ts`, only while the app is open. The board and maps share `CanvasBar`.
- Achievements the player makes up are rows in `achievements`, each for one playthrough, with `earned_on` as a day. One can point at a to-do, which only makes it ready: the player always earns it. Never mix them with official ones, which would come from M4-46 or M5-56. Their tab is off until there is one, and `AchievementsLine` in the progress box is the way in. `src/domain/achievement.ts` has the rules.
- What the player thought at different times is rows in `reviews`, next to the one review on the game, and none ever replaces another. Stars for parts, such as Music, are a list in `part_stars` on `library_entries`, traded with the playthrough like the main stars. `src/domain/review.ts` has the rules.
- A playthrough is a row in `playthroughs`, and `src/storage/playthroughs.ts` starts and switches them. Every page reads only the one with `is_current`. `library_entries` holds the play state, progress, review, stars and extra minutes of the current one. The others keep theirs on their own row, and switching trades them. A new table about what the player found needs a `playthrough_id`, a filter on the current one, and a line in `eraseRow` for `run` in `trash.ts`. The Notes page, cover and tabs belong to the game. Stars start as they were.
- Links open in a browser over the app. The app never reads a wiki page.
- Game lookup uses the server at `extra.lookupUrl` in `app.json`, and hides when that is empty. It sends the title only when "Look it up" is tapped. Never call the live server from tests. No key ever goes in the app. The server is described in `docs/GAME-LOOKUP.md`.
- Each game has one page of free writing, `library_entries.notes`, on the Notes tab. `notes-page.tsx` saves every letter with `setNotes`, which tells no screen, and always reads it fresh. `gameOpens` in settings picks the tab games start on.
- The clock strip on iPhone Duo gets longer when another app has a live activity. `modules/clock-strip` says how far it reaches, and `useClockHeight` passes it on. Never use a fixed number there.
- `modules/listen-controls` keeps Listen going while the phone is locked. The lock screen only ever says Recap. Both modules are missing in Expo Go and tests, so the app has to work without them.
- A package set to `microphonePermission: false` takes the text away from every other one, and the app then closes when someone talks. All of them hold the same text, and the IPA build checks it.
- Listen reads the recap aloud with expo-speech, in `src/state/narrator.ts`. `src/domain/narration.ts` writes the words from `buildRecap` and the same visible entries, never from the database. What is said is always on the page too. Voice, speed and how to say names are settings, read by `src/domain/voice.ts`. They change the sound only. The speed is also on the Listen page and changes while it reads. A downloaded voice changes in the middle of a word through `setPlaybackRate`, and the phone's voice says the line again. Apple's rate isn't a plain multiple, so `voiceSpeeds` has measured numbers from `scripts/speech-rates.swift`.
- The first tap on Listen offers a better voice, Kokoro or Kitten Micro, and `/voice` can add, switch or remove it. `src/domain/voice-packs.json` pins each file by address, size and SHA-256. They come from Hugging Face, stay in the cache folder, and never go in the journal or a backup. When one can't talk, or takes too long, the phone's voice does. Expo runs the async calls of all modules one after another, so a slow answer from iOS holds up every file too. Never make a downloaded voice wait for the phone's list of voices, and give each wait in Listen a limit with `within`.
- The app turns text into sounds itself: `read-aloud.ts` spells out numbers, `voice-sounds.ts` looks words up, and `letter-sounds.ts` guesses the rest, so no name is skipped. Never add espeak, its word lists, or a package that has them. They are GPL. Kitten TTS 2 has a license that can be withdrawn, so stay on 0.8.
- `onnxruntime-react-native` runs those voices. Its version is exact because `patches/` makes it build on this React Native, and `pods/onnxruntime-c.podspec` gets the same version from Microsoft's NuGet package. Change all three together, then run the simulator tour.
- `expo-audio` and `expo-speech-recognition` set the same microphone text in `app.json`. Turning it off in one closes the app when someone talks.
- Talking instead of typing is in `Field`, so new text boxes have it. `src/state/dictation.ts` runs one microphone at a time with expo-speech-recognition, always with `requiresOnDeviceRecognition`. Never fall back to sending sound away, and keep no recording. Import its types only: its code stops Expo Go, which has no microphone here. Tests mock `src/state/microphone.ts`.
- `/memo` asks which game unless it is known, listens, and lets the player tap a kind after talking. Leaving with words in it files them as a note in the Journal. Saving waits for `finishTalking`, or the last word is lost. `startMemo` opens it for a game. Shortcuts open it as `gamejournal://memo?kind=mystery`, so never rename the scheme, the page or the kinds in `src/domain/memo.ts`. It is a plain link and not an App Intent, because expo-app-intents is still alpha.
- `/pick` (What should I play?) and `/numbers` (Your numbers) only read. `src/domain/pick.ts` says which games can be picked and why, `src/domain/numbers.ts` adds up time. Time without a day and sessions without a length are named on the page, never counted as 0. `/year` makes a picture of one year with `src/domain/year-picture.ts`: titles, times and counts, never words from the journal. It is one Svg, so `toDataURL` can share it without another package. What the player leaves out is in the settings `yearLeavesOut` and `yearHidesTime`.
- More, Credits shows `assets/credits.json`, made by `scripts/credits.py` from what the app really ships. Run it after adding a package, or a test fails. More, Privacy and `docs/PRIVACY.md` hold the same text, and a test compares them. Change both when the app connects somewhere new or asks for something new.
- `docs/APP-STORE.md` has the drafts for the App Store. Nothing in it has been sent.
- `src/domain/recap.ts` builds the recap from the player's own words. It never guesses.
- Text being written goes through `useDraft`, so a closed app loses nothing.
- Deleting sets `deleted_at` and offers undo through `useUndo`. Rows only go when the player taps Delete forever, in `src/storage/trash.ts`. Add every new table there.
- Hidden parts are taken out in `src/storage` by `readHider`, before a screen gets them. `src/domain/hidden.ts` names the parts. New text goes through it, in search too, and only `reveal` returns the whole thing. A form opens behind `HiddenGate`, or it would save the harmless name over the real one.
- A backup is one JSON file of table rows, in `src/storage/backup.ts`. Add every new table to its list. Drafts stay out. Each table has a SHA-256, and the replaced journal is kept in `before-restore.json`.
- Export to Obsidian is `/obsidian`. `src/storage/obsidian.ts` writes the notes from what screens may show, so hidden things leave no trace, and the same journal always gives the same files. `src/storage/folder-sync.ts` keeps a fingerprint of each file in `.journal-export.json` in that folder, and never overwrites or removes a note the player changed there. Give a new kind of record a note or a line there too. The folder has the app's name because Mitch asked for it.
- `/spreadsheet` writes and reads Excel files. `src/domain/xlsx.ts` knows the file format and nothing about games, `src/domain/spreadsheet.ts` has the columns, the words it understands and what an import would do, and `src/storage/spreadsheet.ts` gathers and saves. Only the Games sheet is read back. A hidden copy of it, named in `originalSheet`, tells what was changed in Excel from what changed in the app since, so newer notes stay. A list without the app's IDs only fills in what is empty. A new detail of a game gets a line in `columns`. Never rename a column, because older exports have it: move the old name to `aliases`.
- Keep the app name in configuration. Do not build it into storage keys, backup formats or record IDs.
- The first launch doesn't wait for M2-27, M2-28 and M2-30. M2-30 is built already. M1-69, basic backup, comes straight after M0.
- App Store title "Press Pause – Game Journal", subtitle "Video Game Tracker & Backlog". Both are provisional.
- One retro layout, called Desktop. Themes change colors and how edges are drawn: raised buttons in most (`keys`), bevels in Ninety-Eight, heavy lines in Poster. `docs/design/THEMES.md` has the rules and `docs/design/themes.json` has every color. The default is Beige in light mode and Midnight in dark mode. Do not bring back large rounded buttons or gradient covers. The logo is `docs/images/logo.svg`.
- No recruited testers or player studies. Mitch uses the builds, and we fix what gets in the way.

## Rules

- Do not spend money, register names, contact providers, publish, or send journal data anywhere without Mitch's explicit approval.
- Mark a task `[x]` only with evidence on its Evidence line. Say which checks ran on a real iPhone.
- `tools/tracker.html` parses the brief. Keep the `### M0 · P0 · Name` headings, the `- [ ] **M0-01 · Title**` lines, and the Needs, Build, Verify and Evidence lines in that exact form and order. A task may only need tasks listed above it.
- Never renumber or reuse a task ID. New tasks get the next free number, starting at 75.
- Test fixtures are synthetic. Never commit a real journal, backup or key.
- A feature that keeps something with a game gets a small example in the sample game, in `src/storage/sample.ts`. Raise `sampleVersion` then, so players with an older one are offered the new one. `tests/sample.test.ts` fails when an example is missing. The tour on it is in `src/domain/tour.ts`.
- The README roadmap is a summary of the brief. Tick an item there only when every brief task behind it is `[x]`, and update the status note when a milestone ships.
- README images: `banner.png` and `roadmap.png` come from `docs/images/source/*.html` in Chrome at 2x scale. `app.png`, `app-more.png`, `themes.png` and `iphone-duo.png` show real screens from the web preview, at 390 by 844 for a phone and 466 by 678 and 951 by 669 for iPhone Duo. Use only the sample game and made-up titles. Update them when the screens change, and label any concept as a concept.
- The license is PolyForm Strict 1.0.0, in `LICENSE.md`. List any font, theme or copied file from someone else in `THIRD-PARTY.md`. Treat everything pushed here, including pull requests and build logs, as public.
