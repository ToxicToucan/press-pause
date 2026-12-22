# Competitor research

A living document. Add to it before building any feature that another app already has. The apps to study and the tests to run are in [SOURCES.md](SOURCES.md).

**How far this goes so far:** on 22 December 2026 Claude read each app's website or App Store page. Nobody has installed or used any of these apps. Everything below is what the maker says, except lines marked "Our read".

## At a glance

| App | Runs on | Price | Account | Offline |
|---|---|---|---|---|
| [Checkpointr](https://checkpointr.com/features) | Android, iPhone beta | Not stated | Not clear | Not mentioned |
| [Checkpoint: Game Progress Log](https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117) | iPhone | $1.99 | None | Yes |
| [QuestBuddy](https://apps.apple.com/us/app/questbuddy/id6761745831) | iPhone | Free for 3 games, $2.99 once for more | iCloud sync | Not mentioned |
| [Questbook: Game Guides](https://apps.apple.com/us/app/questbook-game-guides/id6824543551) | iPhone, iPad, Mac | Free | iCloud sync | Not mentioned |
| [Save Slot](https://apps.apple.com/us/app/save-slot-game-backlog/id6809217703) | iPhone | Free, with purchases and a subscription | None | Yes |
| [LastSave](https://lastsave.app/) | Windows | Free | Not stated | Yes |
| [Gamepanion](https://docs.gamepanion.app/) | Your own server | Not stated | Sign-in per person | Not mentioned |
| [NextSave](https://nextsave.gg/about) | Web, Steam games | Free | Not stated | Not mentioned |
| [Pause Menu](https://apps.apple.com/us/app/pause-menu/id6781281375) | iPhone | Free | Not stated | Not mentioned |

## Closest to Press Pause

### Checkpoint: Game Progress Log

- **Says it does:** saves where you left off, with notes, objectives, checklists, guide links and important locations. Quick checkpoints with text or photos, Home Screen widgets, and game lookup through IGDB.
- **Our read:** this is the closest match to our first build, already on the App Store at $1.99. It is the one to beat on speed and simplicity. The page does not mention linked records, counters, spoiler controls or a recap read aloud.
- **Check by using it:** taps to save a thought, and how well it answers "where was I?" after a break.

### Checkpointr

- **Says it does:** a checkpoint form with game, status, progress, score, recommend, playtime, date, platform, an optional note with a spoiler flag, and an optional private next-step reminder. Links to nine game stores and services.
- **Our read:** the form covers ten things, and the note and next step come last. For someone mid-game, those two are the whole point. Ours should open on the note.
- **Check by using it:** which fields can be skipped, and whether it works offline.

### QuestBuddy

- **Says it does:** your own sections for quests, gear, NPCs and locations, to-dos with progress rings, reusable quest templates and per-session notes.
- **Our read:** templates are worth considering for M5-57. The page does not say whether one objective can belong to several records, which is central to our design.
- **Check by using it:** linking, and editing a count with an unknown total.

## Useful for one idea

| App | What to learn | Where it matters |
|---|---|---|
| LastSave | An overlay saves notes and screenshots without leaving the game, and sessions build a timeline by themselves | M4-48, M5-54 |
| Save Slot | Share a clip or post and it adds the game to your backlog | M3-42 |
| Questbook | Web pages, PDFs, images and pinned maps in one guide. Deleted items can be restored for 30 days | M1-22, M1-23, M3-36 |
| Gamepanion | Every entry has a spoiler level, and "one function decides what you see" | M1-23. Our brief already asks for a single visibility boundary |
| NextSave | Routes toward 100% that other people can copy and change | M5-57 |
| Pause Menu | Social features, which are a low priority for us | None planned |

## Naming watch

Pause Menu is a gaming app that uses **"Press pause. Find your people."** as its App Store subtitle. It is close enough to matter in the naming review (M2-33). LastSave is no longer a naming problem now that the app is called Press Pause.

## Review template

Copy this when someone has actually used an app. Say who used it, which version, and on what device.

```text
App, version, device, date, who
Evidence: listing, documentation, screenshot, video or hands-on
Test tried (A to E in SOURCES.md) and the task ID it informs
Taps, time, required fields, mistakes and backtracking
Any privacy failure or data loss
1. What it does well
2. What is more complicated than it needs to be
3. Patterns to consider
4. Approaches to avoid
5. How ours could be better
6. What still needs checking, including tests that could not be run
```
