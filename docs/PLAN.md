# Press Pause plan

22 December 2026. This is the short version of [the brief](BRIEF.md), which holds the full requirements and the status of every task. All of M0 and most of M1 are built and waiting for the iPhone check. Shared goals, photos and iPhone Duo support (M1-13, M1-18, M2-70) are partly built. Game lookup (M2-28) is built in the app and hidden until its server is running.

## The goal

Put a game down for months, open the journal, and know what to do next in your own words. **Recap** is the screen that has to work. Everything else either feeds it or waits.

## Milestones

| Milestone | Tasks | Done when |
|---|---:|---|
| M0, first usable build | 10 | You can add a game, save a discovery and a stopping point, close the app, and get a useful recap, all offline |
| M1, essential features | 20 | Basic backup comes first, then characters, counters, progress, backlog and full backup work together |
| M2, first public iPhone release | 9, plus 3 after launch and M3-36, maps with pins | Listen and voice capture work and the release checks pass |
| M3, deeper journal | 14 | Boards, maps, replays and Siri ship one at a time |
| M4, optional connections | 12 | Outside services are added one at a time, each with permission |
| M5, expansion | 10 | Android, desktop, sync and paid features are each justified first |

## First build: M0

Four working sessions, each ending in something you can open on your phone.

| Session | Tasks | What you can do afterwards |
|---|---|---|
| 1 | M0-01, M0-02 | Open the app on your iPhone. Data survives a restart |
| 2 | M0-03, M0-04, M0-05 | Add games, set their status, and move around the app |
| 3 | M0-06, M0-07 | Save a discovery in two taps plus typing, and add objectives and notes |
| 4 | M0-08, M0-09, M0-10 | Write where you left off and open Recap |

After session 4, use it on whatever you are playing. What annoys you decides what gets fixed before M1.

## Getting it onto your iPhone

**M0 is planned to be free.** Expo Go is a free App Store app that runs the project straight from your Windows PC, with no paid Apple membership needed. It does need a free Expo account, signed in on both the PC and the phone.

- Expo Go on the App Store currently supports SDK 58, and Expo says it [moves to SDK 59 in early January](https://expo.dev/changelog/sdk-59-beta). Start on the version Expo Go supports that day, and expect one small upgrade if M0 crosses that date.
- Expo Go cannot include our own native code. Siri needs a custom build, and lock-screen listening probably does too.
- Without a Mac, a custom build on a real iPhone [needs Apple's paid developer program](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid), $99 a year. TestFlight and the App Store need it as well.
- iPhone Duo: the layouts already adapt to the space available. Apple only gives an app the full open screen when it is built with the iOS 27.1 SDK, so what Expo Go shows on a Duo may differ. The full check (M2-70) needs our own build.
- **To check:** sign in at [developer.apple.com/account](https://developer.apple.com/account) and see whether it shows an active membership. Developer Mode on the phone, or a third-party signing service, is a different thing. This does not hold up M0.

## The first launch

Mitch chose a smaller first launch on 22 December 2026. It has 39 tasks, counting iPhone Duo support, the play timer, the game banner, Library shelves and the choice of game page picture, which Mitch added the same day.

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

$4.99 once, for everything, chosen by the owner on 27 December 2026. [APP-STORE.md](APP-STORE.md) has what is left before it can go on sale.

## Risks to settle along the way

| Risk | When it gets settled |
|---|---|
| Writing notes mid-game is a chore, so the recap ends up empty | Using M0 on a real game |
| Speech stops when the phone locks. [One developer reports this](https://developer.apple.com/forums/thread/849627) | A small test at the start of Listen (M2-61), before the rest is built |
| Expo's Siri library is still alpha, checked again on 23 December 2026 | The start of M3-43. Launch does not depend on it. Until then a shortcut opens the voice memo page with a link, which needs no native code of ours |
| [Checkpointr](https://checkpointr.com/) and [Checkpoint](https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117) already save "where you left off" notes. See [the competitor research](research/COMPETITORS.md) | Linked discoveries, spoiler safety, offline use and the recap have to be clearly better |

## Next step

Try the newest build on the iPhone with the checks in [TESTING.md](TESTING.md). Then the private beta gate (M1-25).
