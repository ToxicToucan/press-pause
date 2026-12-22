<p align="center">
  <img src="docs/images/banner.png" alt="Press Pause, Game Journal. Pick up where you left off. A sample note reads: Stopped near the falls. There's a locked door behind the water. Next: try the upper path.">
</p>

# Press Pause – Game Journal

Press Pause is a personal game journal and backlog tracker for iPhone. Put a game down for six months, open your journal, and know what to do next in your own words, without spoilers.

> **Status: planning.** There is no app to install yet. The [first build](#m0-first-build) is up next.

[Planned features](#planned-features) · [Roadmap](#roadmap) · [How it will be built](#how-it-will-be-built) · [Project files](#project-files)

## What it will look like

<p align="center">
  <img src="docs/images/concepts.png" alt="Three design concepts. A Where Was I? recap showing the last stopping point, two next steps and an unsolved locked door. A quick note screen with the words Weird door near the waterfall. A character page for Spider Faces with a count of 17 gold spiders and a list of objectives.">
</p>

These are design concepts, not screenshots. The game and notes in them are made up. Real screenshots will replace them once the first build runs.

## Planned features

- **Where Was I?** One tap shows where you stopped, what to do next, and what you hadn't solved.
- **Quick notes while you play.** Type "weird door" and save. No names, categories or forms needed.
- **People, places and objectives.** Use your own nicknames. The same objective shows up everywhere it matters.
- **Counters.** Track 17 gold spiders with or without knowing the total, and get a reminder at 20.
- **Backlog.** Sort what you're playing, what you've beaten, and what you want to buy or play. You never have to write a journal to use it.
- **Listen.** Hear your recap read aloud while the game loads.
- **No spoilers by default.** The recap uses only what you wrote or chose to reveal.
- **Your notes stay yours.** Works offline with no account, with backup and restore.

## Roadmap

<p align="center">
  <img src="docs/images/roadmap.png" alt="Roadmap in six stages: M0 first build, which is up next, M1 essentials, M2 iPhone launch, M3 deeper journal, M4 connections, and M5 more platforms.">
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
- [ ] Spoiler controls and full backup with images

### M2: iPhone launch

- [ ] Listen to your recap, including with the phone locked
- [ ] Choose the voice and fix how names are pronounced
- [ ] Speak a note instead of typing it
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

React Native and Expo with TypeScript, storing everything on the phone in SQLite. Setup instructions will go here with the first build.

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
