# Press Pause

iPhone-first video game journal and backlog tracker. The owner is Mitch, who develops on Windows and tests on an iPhone.

## Read first

- `docs/BRIEF.md` is the product brief and the only record of task status. Read sections 1 to 5 before coding.
- `docs/PLAN.md` has the build order and the open decisions.
- `docs/IDEAS.md` has ideas that are proposed and not approved. Never build one before Mitch picks it.
- `docs/research/COMPETITORS.md` covers similar apps. Read it before building a feature they already have, and add what you learn. Never say an app was tested when only its website was read.
- `docs/research/SOURCES.md` is the current list of references, grouped by topic with task IDs. Check it when starting a task. `SUPPLIED-RESEARCH.md` is the older, longer ChatGPT version. The brief and plan win where they differ.

## Current milestone

M1, essentials. All of M0 and M1 is built. Mitch checked most of it on the iPhone on 2026-12-23, and the brief says what is still open. Build 216 has all of it, with M2-26, M2-29, M2-30, M2-61, M2-62, M2-63, M3-34, M3-35, M3-36, M3-40 and M3-82 to M3-137, M3-139, most of M3-37, and the Excel, Obsidian and friend picture work, so migrations 1 to 43 have shipped. It also has the bookcase, the new voices, small sounds and the Steam import. The next task is the first open one in M2. Mitch wants few, large builds, not small steps to test. Test everything you can first.

## Run and test

- `npm ci` installs. `npm run format` gives all code the same shape. `npm run check` checks that, the types, the linter and the tests.
- `.github/workflows/tests.yml` runs the same checks for the app and the server on every pull request. Keep its job name, `Tests`, because auto-merge waits for it.
- `npm start` serves the app to Expo Go on the iPhone. Mitch double-clicks `start-windows.cmd` instead.
- `npm run web` opens a browser preview. It is for quick checks and never counts as an iPhone test.
- `.github/workflows/iphone-build.yml` makes the unsigned IPA Mitch sideloads. It runs only by hand or from a `build-ipa` or `simulator-check` label, so it never builds without being asked. Mac runners are free while the repo is public. `publish-ipa` then puts the newest build in a draft release, which only people with write access see, and needs no Mac. Mitch decides what goes on the public Releases page. The `app-store` task signs and uploads to App Store Connect, only from `main` and never for review. Its key is in the `app-store` environment on GitHub, which no other job may use. `docs/APP-STORE.md` has the setup.
- `.github/workflows/windows.yml` tries the PC timer on a real Windows machine when `desktop` changes. The `windows-app` label also builds the installer and tries it, for a draft release.
- `.github/workflows/simulator-tour.yml` taps through the app on an iPhone Duo simulator with `scripts/tour.py`, and prints its screens in the log. Start it with the `simulator-tour` label. Add a check there when a feature needs something only iOS has. It never counts as a check on Mitch's iPhone.
- `.github/workflows/android-build.yml` does the same for Android, with the labels `android-check` and `build-apk`. The iPhone comes first: nothing for Android may change it.
- Never change `bundleIdentifier` in `app.json`. An app with a new ID starts with an empty journal.
- Add packages with `npx expo install` so they match the SDK. Expo Go only runs native modules it already includes.
- Expo changes a lot between versions. Check https://docs.expo.dev/versions/v58.0.0/ before using an Expo API.

## Code map

- `docs/CODE.md` is the map: the layers and the thinking behind them, the folders, how a note travels from a tap to the database, the one tool for each job that comes up often, how to add things, and what to do when something breaks. Each layer and `modules` has a `README.md` with why it is apart. They are written for Mitch too, who is learning from this code. Keep them true when files move.
- Use the tool from "The one way" in `docs/CODE.md` instead of writing another. Give every function that isn't plain from its name a comment in plain words, and every step in a long one that says why.
- Layers from the inside out: `config`, `domain`, `theme`, `storage`, `state`, `components`, `app`. A file uses only its own and the ones before it, and no two files need each other. `tests/structure.test.ts` checks both.
- Every file starts with a comment that says in plain words what it is for. Give a new file one, and put it in the folder of its subject, not loose in `components` or `domain`.
- `src/app` screens and routes, `src/components` shared controls, `src/theme` looks and spacing.
- `src/domain` rules with no React or database in them.
- `src/storage` SQLite. Every write goes through `Database.transaction`. Add a new migration at the end of the list and never edit one that has shipped.
- `server` is the small web service that looks games up in IGDB. It has its own packages and `npm run check`. `docs/GAME-LOOKUP.md` has its answer format, limits and setup. The app must work without it.
- `sync` is another small web service, for the journal on several devices. It keeps locked boxes and can't read them. It is off while `syncUrl` in `app.json` is empty. `docs/SYNC.md` has the design and setup.
- `desktop` is the Windows app: the same journal in a window, and a timer that watches games. Read `docs/WINDOWS.md` before touching it, `play-watch.ts`, `pc-timer.tsx`, any `.web.ts` file, or anything that is dragged.
- `website` is the site. What is in `website/site` on `main` goes online by itself, through `.github/workflows/website.yml`, so anyone can read it. Read its `README.md`. After changing `docs/PRIVACY.md`, the site's words or a theme's colors, run `python3 website/build.py`.
- `src/state` connects screens to the journal and refreshes them after each save. `records.ts` has the hooks for records and `preferences.ts` those for settings.

## Decisions so far

New decisions go on the page of their part, not here, unless they hold everywhere.

Decisions about one part of the app are on a page of their own. **Read the page before touching that part**, because most of what is there was asked for by Mitch or learned from a bug.

| Page | Read it before |
|---|---|
| [looks.md](docs/code/looks.md) | Changing how something looks, how pages use their room, or the tabs |
| [pages-and-boxes.md](docs/code/pages-and-boxes.md) | Making a page or changing how boxes, menus, dragging, messages, sounds or settings work |
| [home-and-shelves.md](docs/code/home-and-shelves.md) | Changing Home, the bookcase, consoles, dragging games or selecting many |
| [writing.md](docs/code/writing.md) | Changing notes, to-dos, text boxes, Notepad mode, scripts or anything the player reads and writes |
| [games.md](docs/code/games.md) | Changing play states, the timer, the recap, playthroughs, ratings, years or the pixel player |
| [guides.md](docs/code/guides.md) | Changing manuals, guides, PDFs, or websites and videos inside the app |
| [focus.md](docs/code/focus.md) | Changing Focus Mode, the page for beside the TV |
| [pictures-and-maps.md](docs/code/pictures-and-maps.md) | Changing photos, covers, maps, drawings in notes, reading a picture, or the board of who knows who |
| [listen.md](docs/code/listen.md) | Changing anything that is read aloud |
| [files.md](docs/code/files.md) | Changing how the journal leaves the app or comes back |
| [SYNC.md](docs/SYNC.md) | Changing the sync, accounts or profiles, or **adding a table, a column, a setting or a migration** |
| [iphone.md](docs/code/iphone.md) | Changing the widget, the lock, the share sheet, the lookup server, or what the app says about privacy |
| [android.md](docs/code/android.md) | Changing what is only for Android, or adding a module in Swift |

These hold everywhere:

- React Native, Expo, strict TypeScript and SQLite.
- Match the Expo SDK to the version Expo Go supports on the App Store, so M0 runs on the iPhone for free. See `docs/PLAN.md`.
- An iPhone opens the project only when Expo Go and the PC are signed in to the same free Expo account.
- `slug` in `app.json` and `journal.db` decide where notes are stored. Changing either starts an empty journal.
- Expo Go cannot cold start offline. `docs/TESTING.md` says what can be tested where.
- Layouts come from `src/theme/layout.ts`, which measures the space available. Never check for a device model or hard-code a screen size. iPhone Duo can change size while the app runs, so change styles rather than swapping screens.
- Set the status bar with the Stack option `statusBarStyle`. The `StatusBar` component is ignored on iPhone.
- Notes and to-dos are all rows in `entries`. `original_text` never changes. Finishing one never finishes a linked one. There are two buttons, + Note and + To-do, and the word discovery is only in the code: a note with a category, or with more in it than text, has `kind` `discovery`. `pickCategory` in `entry-form.tsx` changes it, and nothing written is lost. Only to-dos have a box to tick. `canSolve` in `note-categories.ts` says which notes get Solved and count as open. Anything filled in is enough to save, and `nameFor` makes the name.
- `tests/scenarios.test.tsx` runs cases A to F of the brief's section 7. `tests/journey.test.tsx` runs the whole journey through the real screens. Extend it when a feature joins that journey.
- Another app for other kinds of things is meant to grow from this code later, so read `docs/FOUNDATION.md` before adding to `games`, collections or shelves. A thing on a shelf is a row in `games` with a `kind`, always `game` here. `stateOf` in `kinds.ts` has the words for its state. Files in `src/domain` that don't know about games stay that way, and `tests/foundation.test.ts` checks it. How a game stands on a shelf is a row in `placements`, through `journal.shelves`. It is only looks and never says which games are on a shelf.
- `src/storage/search.ts` lists what can be found and `src/domain/journal/search.ts` matches it. Add new kinds of text there.
- `useJournalQuery` with a `key` keeps its last answer until the next save, so a page opens filled in. What says how things look uses `useLooksOf`, which keeps it through a save too. What has to change on the screen in one step is saved with `setQuietly` first and one loud save last, and read with one query, such as `useShelvedGames`, or boxes jump in between. Leave the key out for anything that depends on the time, on what is hidden, or on `quietTransaction`. Everything that asks with the same `key` at the same time gets one read, because the storage answers one question after another. What is shut is in `src/state/closed-boxes.ts` instead: `useSetClosed` shows it at once, saves it quietly and puts it back when that fails, so never write `closedBoxes` any other way. `Collapsible` starts to open only once what is inside is drawn, and `useReadyPhotos` reads the covers of shut shelves ahead. Ticks use `useOptimisticTick`, which shows them before the save is done, and `useJustFinished`, which keeps a finished line a moment. Menus spring open with `SpringIn`.
- What is used most is in front, the rest is one tap further in and says what is in it, and what is empty waits. Put a new feature where it belongs before giving it a box, a tab or a row of its own ([pages-and-boxes.md](docs/code/pages-and-boxes.md)).
- What can be done to a thing needs a button in sight, not only a hold: the three dots on a row of the journal, and `MorePlate` at the top of a game's page. In rows of choices the picked one comes first, with `usePickedFirst`, which sets the order once so a tap never moves the row. A few choices with an order of their own, such as low to high, keep it. `FormScreen` takes `save`, which keeps Save in view once a form scrolls. Search also finds pages of the app, from `src/domain/app/app-pages.ts`: add new pages of Options there.
- Links open in a browser over the app, except manuals and guides, which open inside it and keep the player's place ([guides.md](docs/code/guides.md)). The app never reads a page by itself, only when the player asks for it in the menu of a guide.
- `docs/APP-STORE.md` has the drafts for the App Store. Nothing in it has been sent.
- Cancel on a form goes through `useCancel`, which drops the draft and offers it back with "Go back to it". `lastBackup` in settings is written before the file is made, or the journal would never match its own backup.
- Text being written goes through `useDraft`, so a closed app loses nothing. Its key has to say everything that tells one form from another, such as `new/from/<source>`, or two forms share a draft. The keeper in `src/state/drafts.ts` tries again when a write fails, and `DraftTrouble` in `Screen` says so meanwhile. What has to be saved together with its draft goes through `draft.save`, and storage retires the draft in the same transaction.
- Deleting sets `deleted_at` and offers undo through `useUndo`. Rows only go when the player taps Delete forever, in `src/storage/trash.ts`. Add every new table there.
- Hidden parts are taken out in `src/storage` by `readHider`, before a screen gets them. `src/domain/journal/hidden.ts` names the parts. New text goes through it, in search too, and only `reveal` returns the whole thing. What leaves the app, such as a file or the widget, also goes through `withoutHiddenText`, or the steps of a hidden checklist tell on it. A form opens behind `HiddenGate`, or it would save the harmless name over the real one.
- Keep the app name in configuration. Do not build it into storage keys, backup formats or record IDs.
- The first launch doesn't wait for M2-27, M2-28 and M2-30. M2-30 is built already. M1-69, basic backup, comes straight after M0.
- The app costs $4.99 once, with nothing to buy inside and no free version, which Mitch chose for the launch. It is for iPhone only (`supportsTablet` is false) until someone tests it on an iPad. iPad support can't be taken away once it has shipped.
- The App Store's app can't install over the sideloaded one, and deleting that deletes the journal. Never tell Mitch to switch before a backup was restored in a second copy and compared. The steps are in `docs/APP-STORE.md`.
- App Store title "Press Pause – Game Journal", subtitle "Video Game Tracker & Backlog". Both are provisional.
- One retro layout, called Desktop. Themes change colors and how edges are drawn: raised buttons in most (`keys`), bevels in Ninety-Eight, heavy lines in Poster. `docs/design/THEMES.md` has the rules and `docs/design/themes.json` has every color. The default is Beige in light mode and Midnight in dark mode. Do not bring back large rounded buttons or gradient covers. The logo is `docs/images/logo.svg`.
- Listen goes on while the phone is locked, but never test that, plan it or ask for it. Mitch wants no more time spent on it.
- No recruited testers or player studies. Mitch uses the builds, and we fix what gets in the way.

## Rules

- Do not spend money, register names, contact providers, publish, or send journal data anywhere without Mitch's explicit approval.
- Mark a task `[x]` only with evidence on its Evidence line. Say which checks ran on a real iPhone.
- `tools/tracker.html` parses the brief. Keep the `### M0 · P0 · Name` headings, the `- [ ] **M0-01 · Title**` lines, and the Needs, Build, Verify and Evidence lines in that exact form and order. A task may only need tasks listed above it.
- Never renumber or reuse a task ID. New tasks get the next free number, starting at 75.
- `tests/random-player.test.ts` uses the journal in random order and checks that undo, backup and hidden parts hold, and `tests/every-page.test.tsx` opens every page of such a journal. `tests/random-taps.test.tsx` taps and writes on those pages in random order, and `tests/random-home.test.tsx` moves games on Home and takes it all back. They use `tests/player.ts`: add new kinds of records there, and new pages to the second. After storage changes, run more with `SEEDS=100` in front, or `SEEDS=5` for the pages.
- Test fixtures are synthetic. Never commit a real journal, backup or key.
- A feature that keeps something with a game gets a small example in the sample game, in `src/storage/sample.ts`. Raise `sampleVersion` then, so players with an older one are offered the new one. `tests/sample.test.ts` fails when an example is missing. The tour on it is in `src/domain/app/tour.ts`.
- The README roadmap is a summary of the brief. Tick an item there only when every brief task behind it is `[x]`, and update the status note when a milestone ships.
- README images: `banner.png` and `roadmap.png` come from `docs/images/source/*.html` in Chrome at 2x scale. `app.png`, `app-more.png`, `themes.png` and `iphone-duo.png` show real screens from the web preview, at 390 by 844 for a phone and 466 by 678 and 951 by 669 for iPhone Duo. Use only the sample game and made-up titles. Update them when the screens change, and label any concept as a concept.
- The license is PolyForm Strict 1.0.0, in `LICENSE.md`. List any font, theme or copied file from someone else in `THIRD-PARTY.md`. Treat everything pushed here, including pull requests and build logs, as public.
