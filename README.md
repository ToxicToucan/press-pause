<p align="center">
  <img src="docs/images/banner.png" alt="Press Pause, Game Journal. Pick up where you left off. A sample note reads: Stopped near the falls. There's a locked door behind the water. Next: try the upper path.">
</p>

# Press Pause – Game Journal

Press Pause is a personal game journal and backlog tracker for iPhone. Put a game down for six months, open your journal, and know what to do next in your own words, without spoilers.

> **Status: the first build is being tested.** You can add games and they stay on the phone. Notes and **Where Was I?** come next. The [first test build](https://github.com/ToxicToucan/press-pause/releases/tag/v0.1.0-build.2) is an unsigned IPA for sideloading, and it hasn't run on a real iPhone yet. The app code is in [PR 1](https://github.com/ToxicToucan/press-pause/pull/1) and moves here once it has run on a real iPhone.

[The app so far](#the-app-so-far) · [Where it is going](#where-it-is-going) · [Themes](#themes) · [iPhone Duo](#iphone-duo) · [Features](#planned-features) · [Roadmap](#roadmap) · [Project files](#project-files)

## The app so far

<p align="center">
  <img src="docs/images/app.png" alt="Three screens from the running app in brown and amber. Home shows the latest game, Lantern Hollow, with pixel art and an Open button. Library shows four made-up games with pixel art covers. Colors lists the themes to pick from.">
</p>

These are real screens from the first build, captured in a browser at iPhone size. The games are made up. Games without box art get a pixel art scene.

## Where it is going

<p align="center">
  <img src="docs/images/concepts.png" alt="Three design concepts. Where was I shows the last stopping point, two next steps and an unsolved locked door. Quick note has the words Weird door near the waterfall. A page for Spider Faces has a count of 17 gold spiders, a reminder at 20 and a to-do list.">
</p>

These three are design concepts, not screenshots.

## Themes

<p align="center">
  <img src="docs/images/themes.png" alt="The same window in sixteen color themes: Beige, Brown, One Dark Pro, Dracula, SynthWave 84, Catppuccin, Tokyo Night, Gruvbox, Nord, Monokai, Rosé Pine, Solarized Light, Ninety-Eight, One-Bit, Blue Disk and Phosphor.">
</p>

One retro layout, sixteen themes. Press Pause is Beige by day and Brown by night unless you pick another. Ten are based on popular code editor themes, and the last four on old computers. [All the colors](docs/design/THEMES.md)

## iPhone Duo

<p align="center">
  <img src="docs/images/iphone-duo.png" alt="Design concept of Press Pause on iPhone Duo in brown and in beige. Closed, it shows one column. Open, it shows the library on the left and the chosen game on the right.">
</p>

Closed, you get one column. Open, your library sits beside the game you picked. This is a design concept. The layouts already adapt to the space available, and testing on a Duo comes later.

## Planned features

- **Where Was I?** One tap shows where you stopped, what to do next, and what you hadn't solved.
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
- [ ] Open **Where Was I?** and get a useful recap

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
- [ ] iPhone Duo, closed and open
- [ ] Accessibility, privacy and App Store checks

Soon after launch: a guided voice interview, cover lookup and custom achievements.

### M3: Deeper journal

- [ ] Separate journals for replays
- [ ] Relationship board with strings between characters
- [ ] Maps with pins, and maps you draw yourself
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

## How it will be built

React Native and Expo with TypeScript, storing everything on the phone in SQLite. Setup instructions arrive with the app code.

## Project files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Build order, launch scope and known risks |
| [docs/BRIEF.md](docs/BRIEF.md) | The full product brief and the status of every task |
| [docs/research](docs/research) | What similar apps do, and the research leads behind it |
| [tools/tracker.html](tools/tracker.html) | Progress tracker. Download it and open it in a browser |
| [docs/design](docs/design) | Theme colors, layout rules and mockups |
| [docs/images](docs/images) | Logo and README images, with their sources |
| [CLAUDE.md](CLAUDE.md) | Instructions for Claude sessions working in this repo |

The tracker starts with a built-in copy of the brief and doesn't read this repo. Choose **Load brief** and pick the current `docs/BRIEF.md` first. **Export updated brief** saves a new `BRIEF.md` to replace it.
