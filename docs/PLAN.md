# Press Pause plan

2 January 2027. This is the short version of [the brief](BRIEF.md), which holds the full requirements and the status of every task. Nearly everything through M3 is built, and the PC and Android versions have started. What is missing most is proof on the iPhone: 21 of 147 tasks are checked there.

[IDEAS.md](IDEAS.md) has 66 ideas. Twelve were picked on 2 January 2027, and the rest are only proposed. Nobody builds one before Mitch picks it.

## The goal

Put a game down for months, open the journal, and know what to do next in your own words. **Recap** is the screen that has to work. Everything else either feeds it or waits.

## Milestones

| Milestone | Tasks | Where it stands on 2 January 2027 |
|---|---:|---|
| M0, first usable build | 10 | All built, 7 checked on the iPhone |
| M1, essential features | 20 | All built, 11 checked. Backup and restore is the important one still open |
| M2, first public iPhone release | 12, 3 of them after launch | All built but the guided voice interview. 3 checked. The release checks are open |
| M3, deeper journal | 77 | 72 built or partly built, none checked. Open: Siri, a larger board, saved references and long recaps |
| M4, optional connections | 12 | Not started. Lists from Steam and Playnite already come in through M3-103 |
| M5, expansion | 13 | Windows, Android and sync are built and being tried. Nothing is released |

## First build: M0

Done in December 2026. It was four working sessions, each ending in something you can open on your phone.

| Session | Tasks | What you can do afterwards |
|---|---|---|
| 1 | M0-01, M0-02 | Open the app on your iPhone. Data survives a restart |
| 2 | M0-03, M0-04, M0-05 | Add games, set their status, and move around the app |
| 3 | M0-06, M0-07 | Save a discovery in two taps plus typing, and add objectives and notes |
| 4 | M0-08, M0-09, M0-10 | Write where you left off and open Recap |

## Getting it onto the iPhone

GitHub builds the app, and TestFlight or a sideloading tool puts it on the phone. The two are different apps with a journal each, so the move between them needs a backup that was restored and compared first. [APP-STORE.md](APP-STORE.md) has the steps. Expo Go still runs the project from the PC for quick tries.

## The first launch

Mitch chose a smaller first launch on 22 December 2026. It has 40 tasks, counting maps with pins, iPhone Duo support, the play timer, the game banner, Library shelves and the choice of game page picture, which Mitch added the same day.

| Change | Why |
|---|---|
| A basic backup is the first task after M0 (M1-69) | You will have real notes by then. Moving from Expo Go to our own build also starts with empty storage, so the notes need a way across |
| The guided voice interview (M2-27) comes after launch | Simple dictation (M2-26) covers the main need with much less work |
| Catalog search and cover lookup (M2-28) come after launch | They depend on another company's permission. You can type a title and add your own cover |
| Custom achievements (M2-30) come after launch | Objectives and counters already cover most of it. Built early, on 23 December 2026, and the launch doesn't wait for it |

The complete backup with images (M1-24) stays in M1. The three later tasks keep their numbers and sit under "After launch" in the brief.

## About the name

- **App Store listing.** Provisionally "Press Pause – Game Journal" with the subtitle "Video Game Tracker & Backlog". They are 26 and 28 characters, inside [the 30-character limit](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) for each.
- **Siri.** "Press pause" is also something people say to control playback, so Siri may confuse the two. This is a guess until it is tested, and it belongs early in the Siri work (M3-43).
- **Conflicts.** A quick web search found no video game journal with this name. [Pause Menu](https://apps.apple.com/us/app/pause-menu/id6781281375), a social app for gamers, uses "Press pause. Find your people." as its App Store subtitle. There are unrelated apps with "Pause" in the name and a "Press Pause Productions" trademark record whose status was not checked. A proper check comes before any public branding.

## Price

$4.99 once, for everything, chosen by the owner on 27 December 2026. The owner has since thought about a free version with a limit, and it is not settled (P56 in [IDEAS.md](IDEAS.md)). [APP-STORE.md](APP-STORE.md) has what is left before it can go on sale.

## Risks to settle along the way

| Risk | When it gets settled |
|---|---|
| Writing notes mid-game is a chore, so the recap ends up empty | Using M0 on a real game |
| Speech stops when the phone locks. [One developer reports this](https://developer.apple.com/forums/thread/849627) | A small test at the start of Listen (M2-61), before the rest is built |
| Expo's Siri library is still alpha, checked again on 23 December 2026 | The start of M3-43. Launch does not depend on it. Until then a shortcut opens the voice memo page with a link, which needs no native code of ours |
| [Checkpointr](https://checkpointr.com/) and [Checkpoint](https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117) already save "where you left off" notes. See [the competitor research](research/COMPETITORS.md) | Linked discoveries, spoiler safety, offline use and the recap have to be clearly better |

## Next step

1. Try the newest build on the iPhone with the checks in [TESTING.md](TESTING.md). A full restore comes first.
2. Mitch picks from [IDEAS.md](IDEAS.md). The advice there is to start with what keeps the journal safe (P1 to P4), then the quick way back into a game (P9 and P10), then the guides (P26 to P29).
3. The release checks, M1-25 and M2-31 to M2-33.
