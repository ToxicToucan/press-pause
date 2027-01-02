<p align="center">
  <img src="docs/images/banner.png" alt="Press Pause, Game Journal. Pick up where you left off. A sample note reads: Stopped near the falls. There's a locked door behind the water. Next: try the upper path.">
</p>

# Press Pause – Game Journal

Press Pause is a personal game journal and backlog tracker for iPhone. Put a game down for six months, open your journal, and know what to do next in your own words, without spoilers.

> **Status: built and being tested.** Everything in the pictures is in the app today and is being tried out, build by build, on an iPhone Duo. It isn't on the App Store yet. The next steps are fixing what gets in the way during real play, then the App Store checks. See [how to run it](#run-it-on-your-iphone).

[The app](#the-app) · [Themes](#themes) · [iPhone Duo](#iphone-duo) · [Features](#what-it-does) · [Roadmap](#roadmap) · [Run it](#run-it-on-your-iphone) · [Project files](#project-files)

## The app

<p align="center">
  <img src="docs/images/app.png" alt="Four screens from the app in blue-black and pale blue. Home is a bookcase. The current game stands on a small wooden stand beside a made-up old computer and a monitor, with where you left off and Start session under it. A row on top has All games, Favorites and a collection named Rainy days. Quick add is a big box to type in, with rows to pick a game and what kind of note it is. A game page has a banner, a row of tabs with pixel icons, and boxes for goals and the recap. Player shows a small pixel person in a pirate hat, a level bar and badges.">
</p>

Tap **Start session** when you start and **I'm done** when you stop. Write a line or two, or nothing. Next time, **Recap** tells you where you were. **Home** is a bookcase you can touch: tap a game to hold its box and turn it around, or pick it up and put it on another shelf. The game you're playing stands on top, and goes into its console when you play it. **Quick add** takes anything else, and you can pick the game later. **Player** is a small pixel person you dress up, who gains levels as you finish games. You can turn it off.

<p align="center">
  <img src="docs/images/app-more.png" alt="Four more screens. Maps shows a map with pins. A board joins five cards with labeled strings such as Wants revenge, Leads and Old friends. Achievements has one to earn and one earned. Notepad mode lists the same journal as folders for each game.">
</p>

Add only what suits the game. A map with pins, a board of who knows who, achievements you make up. Or switch to Notepad mode and just write.

These are real screens, captured in a browser at iPhone size. The games are made up. Lantern Hollow is the sample game, which you can add from the app, tour and delete.

## Themes

<p align="center">
  <img src="docs/images/themes.png" alt="The Home page in nineteen color themes: Midnight, Beige, Brown, Cereal Lane, Poster, One Dark Pro, Dracula, SynthWave 84, Catppuccin, Tokyo Night, Gruvbox, Nord, Monokai, Rosé Pine, Solarized Light, Ninety-Eight, One-Bit, Blue Disk and Phosphor.">
</p>

One retro layout, nineteen themes. Press Pause is Beige by day and Midnight by night unless you pick another. Ten are based on popular code editor themes, four on old computers, and Poster is the loud one. [All the colors](docs/design/THEMES.md)

## iPhone Duo

<p align="center">
  <img src="docs/images/iphone-duo.png" alt="Press Pause at iPhone Duo sizes, in Midnight and in Beige. Closed, Home is one column with the current game on its shelf, beside a made-up old computer and a monitor, and the menu down the right side. Open, the list of games is on the left, the chosen game is in the middle and its tabs run down the right side.">
</p>

Closed, you get one column, with the menu in the strip beside the camera and a button back to your last game. Open, your games sit next to the one you picked. These are real screens too, captured in a browser at the Duo's sizes.

## What it does

**Remember**

- **Recap.** Where you stopped, what to do next and what you hadn't solved, from your own notes.
- **Timeline.** Everything you did in a game, day by day. Slide a finger along the top to travel through it, and write the story of the game itself beside it. See either as a list or as one line from left to right.
- **Listen.** Hear the recap while the game loads, with the phone's voice or a better one you can download.
- **Quick notes.** Type "weird door" and save. It can wait in Quick add until you pick a game. Every text box has a microphone if you'd rather talk.
- **Notepad mode.** Flip your journal into a plain notes app, with a folder for each game. Markdown shows as you type, and `[[links]]` lead to characters, places and other notes.
- **Scripts.** Making a review or a video essay? Turn on a Script tab, pick an outline or short talking points, write it part by part from your own notes, and see how long it takes to say.

**Keep track**

- **To-dos, checklists and counters.** Count 17 gold spiders and get a reminder at 20.
- **Characters and places.** Use your own nicknames. The same to-do shows up everywhere it matters.
- **Maps.** Draw rooms and hallways with a finger, or start from a screenshot. Mark doors, keys and stairs, and pin what you find.
- **Board.** Drag characters around and draw strings between them.
- **Achievements.** Make your own, with a pixel icon.
- **Playthroughs.** Start again with a clean journal and keep the old one.

**Sort your backlog**

- **All your games on Home.** Shelves, collections, an Up next list, star ratings and reviews. You never have to write a journal to use it.
- **Play time.** Time each session with one button that starts, pauses and shows the clock, and see your hours by game, month and year.
- **What should I play?** Picks something from your backlog and says why.

**Yours**

- **No spoilers.** The recap uses only what you wrote or chose to reveal, and you can hide any part of a note.
- **Your pictures.** Use a photo as a cover, or one of 52 pixel art scenes.
- **At a glance.** The session timer in the Dynamic Island, and a Home Screen widget with your current game and what's next.
- **Excel, both ways.** Export your games and notes to a spreadsheet, or bring in a list you already have.
- **Your Steam games.** Make a list on your PC, from Steam or Playnite, and [pick which games come in](docs/IMPORT.md).
- **On your phone.** No account and no tracking. Your notes work offline, with a backup file you can save and restore.

## Roadmap

<p align="center">
  <img src="docs/images/roadmap.png" alt="Roadmap in six stages: M0 first build and M1 essentials, which are in testing, M2 iPhone launch, M3 deeper journal, M4 connections, and M5 more platforms.">
</p>

M0 to M2 lead to the first public release. Everything after that ships one piece at a time.

**Built** means it is in the app and passes its tests. A box gets its tick once it has also been checked on a real iPhone.

### M0: First build

All built.

- [x] Add games and sort your backlog
- [x] Save discoveries, objectives and notes offline
- [x] Write where you left off when you stop playing
- [x] Open **Recap** and know what to do next

### M1: Essentials

All built.

- [ ] Basic backup and restore, before anything else
- [x] Characters, groups, nicknames and locations
- [x] Counters, progress bars, checklists and reminders
- [x] Custom covers, portraits and screenshots
- [x] Search, star ratings, collections and wiki links
- [x] Color themes and a simple or advanced view
- [ ] Spoiler controls and full backup with images

### M2: iPhone launch

All built except the last item, which is under way.

- [ ] Listen to your recap
- [x] Choose the voice and fix how names are pronounced
- [x] Speak a note instead of typing it
- [ ] Maps from your own screenshots, with pins
- [x] iPhone Duo, closed and open
- [ ] Accessibility, privacy and App Store checks

Soon after launch: a guided voice interview, and cover lookup for everyone. Custom achievements were planned for then too, and are already built.

### M3: Deeper journal

- [ ] Separate journals for replays (built)
- [ ] Relationship board with strings between characters (built)
- [ ] Maps you draw yourself (mostly built)
- [ ] Siri, Shortcuts and the Action button (built)
- [ ] A backup that saves itself to a folder (built)
- [ ] Statistics and review history (partly built)
- [ ] Longer recaps
- [ ] Export to Obsidian as linked notes, or keep your notes there and write in both (built)
- [ ] Notepad mode with folders and Markdown (built)
- [ ] Scripts for video reviews and essays (built)
- [ ] Excel export and import (built)
- [ ] A lock with Face ID (built)
- [ ] A pixel bookcase and consoles for your games (built)
- [ ] A timeline for each game (built)
- [ ] Manuals, websites and videos inside the app (built)
- [ ] Drawings in notes (built)

### M4: Connections

All optional, and only where the service allows it.

- [ ] Wiki directory and RetroAchievements progress
- [ ] Import from Playnite (from a list: built)
- [ ] Questions about your own notes, and hints you control

### M5: More platforms

- [ ] Windows (built, being tried)
- [ ] Android (built, being tried)
- [ ] macOS
- [ ] Optional sync between devices (built, not switched on)

This is the short version. [The plan](docs/PLAN.md) explains the order, and [the brief](docs/BRIEF.md) tracks every task. [Ideas](docs/IDEAS.md) has what might come next. None of it is decided.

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

Keep the PC window open while you use the app. Deleting Expo Go deletes the journal, so save a backup file from Options first. [Testing](docs/TESTING.md) explains what works without a connection.

**If the phone can't connect,** check that both are on the same Wi-Fi and that any VPN is off.

## How it is built

React Native and Expo SDK 58 with TypeScript, storing everything on the phone in SQLite.

| Command | What it does |
|---|---|
| `npm ci` | Installs everything |
| `npm start` | Serves the app to Expo Go |
| `npm run format` | Gives all code the same shape |
| `npm run check` | Format, type check, linter and tests |
| `npm run web` | Quick browser preview |

## Project files

| File | What it is |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Build order, launch scope and known risks |
| [docs/BRIEF.md](docs/BRIEF.md) | The full product brief and the status of every task |
| [docs/CODE.md](docs/CODE.md) | A map of the code, for reading it or changing it |
| [docs/TESTING.md](docs/TESTING.md) | What to check on the iPhone, and what offline means in Expo Go |
| [docs/research](docs/research) | What similar apps do, and the research leads behind it |
| [tools/tracker.html](tools/tracker.html) | Progress tracker. Download it and open it in a browser |
| [docs/design](docs/design) | Theme colors, layout rules and mockups |
| [docs/images](docs/images) | Logo and README images, with their sources |
| [CLAUDE.md](CLAUDE.md) | Instructions for Claude sessions working in this repo |

The tracker starts with a built-in copy of the brief and doesn't read this repo. Choose **Load brief** and pick the current `docs/BRIEF.md` first. **Export updated brief** saves a new `BRIEF.md` to replace it.

## License

Copyright 2026 ToxicToucan. You can read this code and run it for noncommercial use under the [PolyForm Strict License 1.0.0](LICENSE.md). It does not allow sharing copies, making changes or selling it. This is not an open source license. Fonts and theme colors from other projects are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
