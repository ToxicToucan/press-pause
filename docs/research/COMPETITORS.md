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
| LastSave | An overlay saves notes and screenshots without leaving the game, and sessions build a timeline by themselves | M3-111, M4-48, M5-54 |
| Save Slot | Share a clip or post and it adds the game to your backlog | M3-42 |
| Questbook | Web pages, PDFs, images and pinned maps in one guide. Deleted items can be restored for 30 days | M1-22, M1-23, M3-36, M3-127 |
| Gamepanion | Every entry has a spoiler level, and "one function decides what you see" | M1-23. Our brief already asks for a single visibility boundary |
| NextSave | Routes toward 100% that other people can copy and change | M5-57 |
| Pause Menu | Social features, which are a low priority for us | None planned |

A quick web search on 2026-12-27 found no journal that reads a game's item screen from a photo, as M3-95 does. It wasn't a full search.

## Bringing in a Steam library

From App Store pages read on 2026-12-28. Nobody installed these apps.

| App | What it says |
|---|---|
| [Gamery](https://apps.apple.com/us/app/id1607763458) | Imports from Steam. Free, with purchases |
| [Backloggr](https://apps.apple.com/us/app/backloggr/id6761012462) | Imports from Steam and three consoles, 20 games for each platform for free, all of them with Pro |
| [Backlog](https://apps.apple.com/app/id6450838425) | Connects a Steam account, brings hours along, and lets you give each game a status before it is added |

[Valve's terms](https://steamcommunity.com/dev/apiterms) for the Steam Web API want a key kept secret and a privacy policy, and don't mention paid apps.

## How others find covers and wikis

Checked on 22 December 2026 from websites, documentation and a few test searches. Nobody installed or used these apps. No code was copied. Bears on M1-22, M2-28, M4-44 and M4-45.

| Who | Where covers and game info come from |
|---|---|
| [Checkpoint](https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117), $1.99 | IGDB, named in its version 1.9 notes |
| [Checkpointr](https://checkpointr.com/help) | IGDB for game data. Covers not stated |
| [LastSave](https://lastsave.app/) | IGDB for details and covers |
| [Playlogged](https://apps.apple.com/us/app/playlogged/id6760157713), free | IGDB |
| [GameTrack](https://apps.apple.com/app/id1136800740), subscription | Version notes mention IGDB and SteamGridDB |
| [Questbook](https://apps.apple.com/us/app/questbook-game-guides/id6824543551) | No lookup. The player saves wiki pages, and the app returns to the same spot |
| [Gamepanion](https://docs.gamepanion.app/adr/0002-on-demand-lookups-not-crawling/) | An early decision, since replaced, fetched one wiki page on request and kept facts plus a link |
| QuestBuddy, Save Slot, NextSave, Pause Menu | The pages we read do not say where covers come from |

**Wikis by name has been done.** [Link Utilities](https://knarzwerk.de/en/playnite-extensions/link-utilities/) for Playnite tries the exact game name on about 40 sites and saves the pages that exist. Its author turns off automatic Wikipedia links because of [false matches](https://knarzwerk.de/en/playnite-extensions/link-utilities/supported-websites-for-add-search-function/). [Indie Wiki Buddy](https://getindie.wiki/) publishes a list of 879 mappings from big wiki hosts to independent wikis. We could not confirm the license of that list.

### What a paid app can use

| Source | Finding |
|---|---|
| LaunchBox Games Database | No public API as of December 2026, only a [request for one](https://feedback.launchbox-app.com/p/public-api-access-for-the-launchbox-games-database-globewithmeridianswrench). There is a daily file, and its developer [asks to be contacted](https://forums.launchbox-app.com/topic/30123-launchbox-games-db-external-scraper/) before others build on it. No terms for paid apps found |
| ScreenScraper, one of [Batocera's sources](https://wiki.batocera.org/scrape_from) | Calls its data Creative Commons without saying which license on the pages read. Ask first |
| IGDB | Free commercial partnership needed. Its [API schema](https://api.igdb.com/v4/igdbapi.proto) also has Wikia (Fandom), Wikipedia and official site link types, so one lookup may return both cover and wiki. How many games have a wiki link is untested |
| Steam store | No key needed, but the [Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/) allows personal, non-commercial use. In 10 test searches it missed Symphony of the Night, Ocarina of Time, Mother 3 and Bloodborne |
| SteamGridDB | Another project [quotes its terms](https://github.com/botchris/game-vault/pull/23) as personal, non-commercial and no automated use. We did not read the terms ourselves |
| Fandom | [Text is usually reusable with credit](https://support.fandom.com/hc/en-us/articles/360035075654-I-want-to-reuse-text-or-images-from-a-Fandom-wiki). Fandom cannot license the images. Its Terms of Use would not load, so its rules on automated access are unread |
| wiki.gg | [Use the API, not scraping](https://support.wiki.gg/wiki/Automation_policy). The Terraria wiki's license is non-commercial, so check each wiki |
| Wikidata and Wikipedia | Untested. Our cloud machine was rate limited |

Opening a wiki in the browser copies nothing, so it avoids the text and image license questions.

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
