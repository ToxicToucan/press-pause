# Press Pause for Windows

The PC version is the same journal as on the iPhone, in a window of its own, with one thing a phone can't do: it notices the game you play and times it. It is a first try. Its journal is separate from the one on the phone. The sync that joins them is built and still off, see [SYNC.md](SYNC.md).

## The parts

| Where | What it does |
|---|---|
| `desktop/watch` | The watch, in Rust. It knows nothing about the journal. `rules.rs` decides, `picture.rs` tells a cutscene from a menu, `games.rs` tells a game from another program, `pads.rs` reads controllers, and `windows/` asks Windows. |
| `desktop/app` | The window, the icon beside the clock, and a loop that asks the watch once a second. Made with Tauri, which uses the browser that comes with Windows, so the app stays small. |
| `src/state/play-watch.ts` | The journal's side. It presses the same buttons a player would: start, pause and correct the time. |
| `src/components/session/pc-timer.tsx` | What the Timer page shows on a PC. |

## When the timer runs

1. A game opens and comes to the front: it starts. A game that isn't in the journal yet is added.
2. Each key, mouse move, button or stick says that someone plays. A stick that is held says so too.
3. After five seconds with nothing touched, it looks at the picture once a second. Something new keeps the timer on.
4. After a minute with neither, it pauses. Playing ended when the last sign was seen, so that minute isn't counted. A touch starts it again.
5. "I was playing" adds the time back.
6. Press Pause in the journal also holds the watch, until Unpause.

The wait and the look at the picture can be set for each game, on the Timer page.

**What counts as new.** The screen is made 64 by 36 gray dots small, and each look is compared with all earlier ones since the last touch. A menu that blinks, drifts or turns shows the same things again, so it counts as still. A cutscene doesn't repeat itself. Four of the last ten looks have to be new. After 45 minutes without a touch it pauses anyway, because some title screens play a demo all night.

**Where it can be wrong.** A menu with a long film behind it that never repeats looks like a cutscene. A long, still scene looks like a menu. Emulators count as one game, whichever game runs in them.

## What it never does

- Open a game's memory, put code into it, or hook into it. Anti-cheat programs look for that. It uses what Windows gives every program: which window is in front, when something was last touched, and the picture of the screen, the way recording programs get it.
- Learn which key was pressed.
- Save or send a picture. The small copies stay in memory and go with the next touch.
- Look at the picture while someone plays, or while another window is in front.
- Put a path of the PC in the journal. Those are in `games-on-this-pc.json` beside it, because they often have a person's name in them.

## Names that never change

The identifier in `desktop/app/tauri.conf.json` and `use_https_scheme` in `main.rs` decide where the journal is stored. Changing either starts an empty one.

## Build and test

- `cd desktop && npm ci && npm run build` makes the installer, on Windows with Rust installed.
- `cargo test -p play-watch` runs the rules anywhere.
- `.github/workflows/windows.yml` runs the watch beside a pretend game on a real Windows machine whenever `desktop` changes. The `windows-app` label builds the installer too, plays the pretend game beside the app and looks in the journal for the time.
- What only a real PC can show: real games in full screen, controllers, two screens, a laptop with two graphics chips, and HDR.

## Not there yet

- Sync with the phone, until its server is set up and `syncUrl` is filled in. A backup from the phone can be restored on the PC.
- Looking a game up: the server only answers the iPhone app and a preview on `localhost`.
- The daily copies of the journal that the phone keeps, and the copy from before a restore after the app was closed.
- A signature, so Windows warns before the first start. A certificate costs money.
- The licenses of the Rust packages on the Credits page, and a privacy text for the PC. Both are needed before anyone else gets it.
