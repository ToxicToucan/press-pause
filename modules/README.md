# Code for the phone itself

Most of the app is TypeScript and runs the same everywhere. A few things only the phone can do. Each of those has a folder here, with one job and as little code as that job needs.

| Folder | What it does | Who uses it |
|---|---|---|
| `app-lock` | Covers the app until Face ID, a finger or the passcode opens it | `src/state/app-lock.ts` |
| `app-shortcuts` | What Siri, Shortcuts and the Action button can ask for | `src/state/asked-outside.ts` |
| `backup-folder` | Puts backups in a folder in Files that the player picked | `src/state/files/backup-folder.ts` |
| `clock-strip` | Says how much room iPhone Duo leaves beside its clock | `src/components/tabs/clock-strip.tsx` |
| `glance` | The timer in the Island, and the Home Screen widget | `src/state/glance.ts` |
| `listen-controls` | The buttons of Listen on the lock screen and on headphones | `src/state/listen/lock-screen.ts` |
| `more-voices` | The voices Kokoro and Pocket | `src/state/listen/kokoro-and-pocket.ts` |
| `note-editor` | The box for writing notes, which shows bold as bold | `src/components/writing/note-editor.tsx` |
| `pdf-pages` | Shows PDFs, finds words in them, and saves a website as one | `src/components/guides/pdf-pages.tsx` |
| `pencil` | Tells an Apple Pencil from a finger | `src/components/sketch/pencil-view.tsx` |
| `phonon` | The voice Phonon | `src/state/listen/phonon.ts` |
| `pokka` | The voices of Pokka, such as Reaper | `src/state/listen/pokka.ts` |
| `read-screen` | Reads the words in a picture | `src/state/pictures/read-screen.ts` |
| `share-in` | Takes in what other apps share | `src/state/files/share-box.ts` |
| `soft-sounds` | Plays the small sounds, quiet when the phone is | `src/state/sound-player.ts` |
| `still-sheet` | Keeps a page still while something on it is dragged | `src/components/page/still-sheet.tsx` |
| `vault-folder` | Keeps a folder of Obsidian open | `src/state/files/vault-folder.ts` |

## How one is built

- `ios` is Swift and `android` is Kotlin. Where a folder has both, they do the same and answer with the same words, so the TypeScript doesn't need to know which phone it is on.
- `…Module` is the door. It lists what TypeScript can call and hands each call on. Start reading there.
- `expo-module.config.json` tells Expo that the folder exists.
- `glance/widget` and `share-in/extension` are small programs of their own. iOS runs them apart from the app, even while it is closed. They can't read the journal, only what the app put in a shared folder for them. The files in `plugins` add them to the build. `app-shortcuts/app` goes into the app itself the same way.
- `pokka` runs a library written in Rust. The folder `pokka` at the top has its code, and its `build-ios.sh` makes `Pokka.xcframework` on a Mac before the app is built.

## Rules

- **The app works without each of them.** The browser, Expo Go and the tests have none of this code. The file in the last column looks whether it is there and has another answer when it isn't.
- **No rules in here.** What a note means or when a session ends is decided in `src/domain`, once, for all phones.
- **A change only shows after a new build.** A save doesn't bring it to the phone the way it does for TypeScript, and the tests don't run it. Try it with the simulator tour or on the phone.
