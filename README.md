<p align="center">
  <img src="docs/images/banner.png" alt="Press Pause, Game Journal. Pick up where you left off. A sample note reads: Stopped near the falls. There's a locked door behind the water. Next: try the upper path.">
</p>

# Press Pause – Game Journal

Press Pause is a personal game journal and backlog tracker for iPhone. Put a game down for six months, open your journal, and know what to do next in your own words, without spoilers.

> **Status: the first build is being tested.** You can sort your backlog into shelves and collections, write notes, to-dos, checklists and discoveries, keep track of places, characters and counts, add photos, save wikis, search all of it, time how long you play, and open **Recap** to see where you stopped. It all stays on the phone. You can save everything to a backup file and restore it. See [how to run it](#run-it-on-your-iphone).

[The app so far](#the-app-so-far) · [Where it is going](#where-it-is-going) · [Themes](#themes) · [iPhone Duo](#iphone-duo) · [Run it](#run-it-on-your-iphone) · [Features](#planned-features) · [Roadmap](#roadmap) · [Project files](#project-files)

## The app so far

<p align="center">
  <img src="docs/images/app.png" alt="Three screens from the running app in blue-black and pale blue. Library shows shelves named Playing, On hold and Haven't started, with pixel art covers that glow green or yellow. A game page has a banner of its cover, a row of tabs for the journal, mysteries, items and places, two buttons that say Press Pause and I'm done, a running timer and a closed Recap box. Recap shows where the player stopped and what comes next, with a Listen button.">
</p>

These are real screens, captured in a browser at iPhone size. The games are made up. Use your own photo as a cover, or one of 52 pixel art scenes.

## Where it is going

<p align="center">
  <img src="docs/images/concepts.png" alt="Three design concepts. Where was I shows the last stopping point, two next steps and an unsolved locked door. Quick note has the words Weird door near the waterfall. A page for Spider Faces has a count of 17 gold spiders, a reminder at 20 and a to-do list.">
</p>

These three are design concepts, not screenshots.

## Themes

<p align="center">
  <img src="docs/images/themes.png" alt="The same window in sixteen color themes: Beige, Brown, One Dark Pro, Dracula, SynthWave 84, Catppuccin, Tokyo Night, Gruvbox, Nord, Monokai, Rosé Pine, Solarized Light, Ninety-Eight, One-Bit, Blue Disk and Phosphor.">
</p>

One retro layout, seventeen themes. Press Pause is Beige by day and Midnight by night unless you pick another. Ten are based on popular code editor themes, and the last four on old computers. [All the colors](docs/design/THEMES.md)

## iPhone Duo

<p align="center">
  <img src="docs/images/iphone-duo.png" alt="Design concept of Press Pause on iPhone Duo in brown and in beige. Closed, it shows one column. Open, it shows the library on the left and the chosen game on the right.">
</p>

Closed, you get one column. Open, your library sits beside the game you picked. This is a design concept. The layouts already adapt to the space available, and testing on a Duo comes later.

## Planned features

- **Recap.** One tap shows where you stopped, what to do next, and what you hadn't solved.
- **Quick notes while you play.** Type "weird door" and save. No names, categories or forms needed.
- **People, places and objectives.** Use your own nicknames. The same objective shows up everywhere it matters.
- **Counters.** Track 17 gold spiders with or without knowing the total, and get a reminder at 20.
- **Backlog.** Sort what you're playing, what you've beaten, and what you want to buy or play. You never have to write a journal to use it.
- **Listen.** Hear your recap read aloud while the game loads.
- **No spoilers by default.** The recap uses only what you wrote or chose to reveal.
- **Sixteen themes.** From warm brown to a green-screen terminal.
- **iPhone Duo.** Your library and your game side by side when it's open.
- **Your notes stay yours.** Works offline with no account, with backup and restore.

## Roadmap

<p align="center">
  <img src="docs/images/roadmap.png" alt="Roadmap in six stages: M0 first build, which is in progress, M1 essentials, M2 iPhone launch, M3 deeper journal, M4 connections, and M5 more platforms.">
</p>

M0 to M2 lead to the first public release. Everything after that ships one piece at a time.

### M0: First build

- [ ] Add games and sort your backlog
- [ ] Save discoveries, objectives and notes offline
- [ ] Write where you left off when you stop playing
- [ ] Open **Recap** and know what to do next

### M1: Essentials

- [ ] Basic backup and restore, before anything else
- [ ] Characters, groups, nicknames and locations
- [ ] Counters, progress bars, checklists and reminders
- [ ] Custom covers, portraits and screenshots
- [ ] Search, star ratings, collections and wiki links
- [ ] Color themes and a simple or advanced view
- [ ] Spoiler controls and full backup with images

### M2: iPhone launch

- [ ] Listen to your recap, including with the phone locked
- [ ] Choose the voice and fix how names are pronounced
- [ ] Speak a note instead of typing it
- [ ] Maps from your own screenshots, with pins
- [ ] iPhone Duo, closed and open
- [ ] Accessibility, privacy and App Store checks

Soon after launch: a guided voice interview, cover lookup and custom achievements.

### M3: Deeper journal

- [ ] Separate journals for replays
- [ ] Relationship board with strings between characters
- [ ] Maps you draw yourself
- [ ] Siri and Shortcuts
- [ ] Statistics, review history and longer recaps

### M4: Connections

All optional, and only where the service allows it.

- [ ] Wiki directory and RetroAchievements progress
- [ ] Import from Playnite
- [ ] Questions about your own notes, and hints you control

### M5: More platforms

- [ ] Android, Windows and macOS
- [ ] Optional sync between devices

This is the short version. [The plan](docs/PLAN.md) explains the order, and [the brief](docs/BRIEF.md) tracks every task.

## Run it on your iPhone

There are two ways, and each keeps its own separate journal.

### Install the app itself

This one needs no PC once it is installed. Download the newest `.ipa` from [Releases](https://github.com/ToxicToucan/press-pause/releases) while signed in to GitHub, then open it in your sideloading tool, which signs it for your phone. Install new builds over the old one, because deleting the app deletes the journal.

### Run it from your PC with Expo Go

It is free. You need a Windows PC and an iPhone on the same Wi-Fi.

**Once**

1. On the PC, install [Node.js 24 LTS](https://nodejs.org).
2. Make a free account at [expo.dev/signup](https://expo.dev/signup).
3. On the iPhone, install [Expo Go](https://apps.apple.com/app/expo-go/id982107779), tap the account icon at the top right, and sign in.

**Each time**

1. Double-click `start-windows.cmd` in this folder. The first run takes a few minutes and asks you to sign in to the same Expo account. If Windows asks about network access, allow private networks.
2. Point the iPhone camera at the QR code and tap the link.

Keep the PC window open while you use the app. Deleting Expo Go deletes the journal, so save a backup file from More first. [Testing](docs/TESTING.md) explains what works without a connection.

**If the phone can't connect,** check that both are on the same Wi-Fi and that any VPN is off.

## How it is built

React Native and Expo SDK 58 with TypeScript, storing everything on the phone in SQLite.

| Command | What it does |
|---|---|
| `npm ci` | Installs everything |
| `npm start` | Serves the app to Expo Go |
| `npm run check` | Type check, linter and tests |
| `npm run web` | Quick browser preview |

## Project files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Build order, launch scope and known risks |
| [docs/BRIEF.md](docs/BRIEF.md) | The full product brief and the status of every task |
| [docs/TESTING.md](docs/TESTING.md) | What to check on the iPhone, and what offline means in Expo Go |
| [docs/research](docs/research) | What similar apps do, and the research leads behind it |
| [tools/tracker.html](tools/tracker.html) | Progress tracker. Download it and open it in a browser |
| [docs/design](docs/design) | Theme colors, layout rules and mockups |
| [docs/images](docs/images) | Logo and README images, with their sources |
| [CLAUDE.md](CLAUDE.md) | Instructions for Claude sessions working in this repo |

The tracker starts with a built-in copy of the brief and doesn't read this repo. Choose **Load brief** and pick the current `docs/BRIEF.md` first. **Export updated brief** saves a new `BRIEF.md` to replace it.

## License

Copyright 2026 ToxicToucan. You can read this code and run it for noncommercial use under the [PolyForm Strict License 1.0.0](LICENSE.md). It does not allow sharing copies, making changes or selling it. This is not an open source license. Fonts and theme colors from other projects are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
