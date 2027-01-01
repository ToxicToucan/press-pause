# Press Pause for Windows

The PC version is the same journal as on the iPhone, in a window of its own, with one thing a phone can't do: it notices the game you play and times it. It is a companion beside the game, for notes and guides. Its journal is separate from the one on the phone. The sync that joins them is built and still off, see [SYNC.md](SYNC.md).

## The parts

| Where | What it does |
|---|---|
| `desktop/watch` | The watch, in Rust. It knows nothing about the journal. `rules.rs` decides, `picture.rs` tells a cutscene from a menu, `games.rs` tells a game from another program, `pads.rs` reads controllers, and `windows/` asks Windows. |
| `desktop/app` | The window, the icon beside the clock, and a loop that asks the watch once a second. Made with Tauri, which uses the browser that comes with Windows, so the app stays small. |
| `packs.rs` and `src/state/pc-packs.ts` | What can be downloaded: a voice, and what types up speech. Only from Hugging Face, and each file is checked by its size and SHA-256. |
| `voice.rs` and `voice-engine.web.ts` | The voice Phonon for Listen, see [listen.md](code/listen.md). |
| `hearing.rs` and `microphone.web.ts` | Talking instead of typing, see [writing.md](code/writing.md). |
| `lock.rs`, `lock.html` and `app-lock.web.ts` | The lock with Windows Hello, see [iphone.md](code/iphone.md). |
| `src/state/play-watch.ts` | The journal's side. It presses the same buttons a player would: start, pause and correct the time. |
| `src/components/session/pc-timer.tsx` | What the Timer page shows on a PC. |

## Where things are kept

Everything is in `%LOCALAPPDATA%\com.toxictoucan.gamejournal.desktop`.

| What | Why there |
|---|---|
| `journal.db` | The journal, a SQLite file. `src/storage/desktop-driver.ts` asks `journal.rs` for each step. A browser's own storage can be cleared by the browser, so it isn't used. |
| `copies` | The copies of each day, the same as on the phone. |
| `before-restore.json` | The journal from before the last restore. |
| `guides` | The PDFs of manuals and guides, named by what is in them. See [guides.md](code/guides.md). |
| `downloads` | The voice and what types up speech, each in a folder named by its version. They can always be downloaded again. |
| `lock.json` | Whether the lock is on, and the colors for its cover. It belongs to this PC, so it is not in the journal. |
| `obsidian-folder.txt`, `games-on-this-pc.json` | Paths of this PC. They often have a person's name in them, so they are never in the journal. |

- Each time the page loads, `journal.rs` closes what was open, so half a save is undone and never stays locked.
- The page can only ask for plain file names in these folders. `files.rs` opens the window of Windows that asks where a file goes, and only there may a file land anywhere else.
- `look_up` in `files.rs` reaches the lookup server and the covers of IGDB, and nothing else.
- The website of a guide lies in the window as a page of its own. It can't ask the program for anything.
- What a PC does differently is in files with `.web` in their name, and `isDesktop` and `thisDevice` in `src/config/desktop.ts` tell a page where it is.

## Mouse and keyboard

- `src/domain/app/shortcuts.ts` has the keys, and the page Mouse and keyboard under Options shows them from the same list. A form or a box says what Save, Undo and Back do with `useShortcut`; the last one that opened answers.
- `useTouchOrMouse` in `src/components/touch/touch-or-mouse.ts` makes a mouse look like a finger. Use it for anything that is dragged, because React Native only tells of fingers there.
- A right click does what holding does. That is a small change to React Native Web, in `patches`.
- `src/components/touch/mouse-and-keyboard.web.tsx` has the rest: shelves that slide with the mouse, the side button, F11, and the square scrollbars.

## Beside a game

When a game starts, its page comes up in the journal, unless the player is writing or in a form. The window never comes to the front by itself, or it would cover the game. "Open its page when I start playing" on the Timer page turns it off.

On a PC that knows the program of a game, Start session is called Play and starts the game too (`play_game` in `timer.rs`). The watch then starts the session, as with any game. It knows the program once the game was played with the app open, and "On this PC" in Details picks one by hand. Games from Steam are started through Steam, so its overlay and saves work. The page can only start programs that are in `games-on-this-pc.json` as games. There is nothing for emulators or their game files, and the app never comes with any.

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

The identifier in `desktop/app/tauri.conf.json` and `use_https_scheme` in `main.rs` decide where the journal and what the page itself keeps are stored. Changing the first starts an empty journal.

## Build and test

- `cd desktop && npm ci && npm run build` makes the installer, on Windows with Rust and CMake installed. CMake builds whisper.cpp. `desktop/.cargo/config.toml` keeps it from being made for one processor only, and makes Microsoft's compiler build it fast.
- `cargo test -p play-watch` runs the rules anywhere, and `cargo test -p press-pause` the files and the journal. On Linux, `cargo build -p press-pause` makes the app too, without the timer.
- `.github/workflows/windows.yml` runs the watch beside a pretend game on a real Windows machine whenever `desktop` changes. The `windows-app` label builds the installer too, plays the pretend game beside the app and looks in the journal for the time.
- What only a real PC can show: real games in full screen, controllers, two screens, a laptop with two graphics chips, and HDR.

## Not there yet

- Sync with the phone, until its server is set up and `syncUrl` is filled in. A backup from the phone can be restored on the PC, except a large one (`.journalbackup`).
- The voices Kokoro and Pocket, talking in other languages than English, and voice memos from a shortcut.
- Markdown that shows its looks while typing. It shows them in a saved note.
- A signature, so Windows warns before the first start. A certificate costs money.
- The licenses of the Rust packages on the Credits page. They are needed before anyone else gets it.
