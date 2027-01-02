# What only the iPhone has

Read this before changing the widget, the lock, the share sheet, the lookup server, or what the app says about privacy. All Swift code is in `modules`.

## The Island and the widget

The timer in the Island and the Home Screen widget are one extension in `modules/glance`, added to the Xcode project by `plugins/with-glance.js`. `src/state/glance.ts` sends a new picture of things after each save, and only `src/domain/app/glance.ts` decides what goes in it, from records without their hidden parts. iOS counts the time itself, so nothing runs while the app is closed.

Pausing keeps the Island, and it starts once for each stretch of playing, or one the player swiped away would come back. The Lock Screen leaves the game's name out unless `namedWhenLocked` is on, and while `appLock.isOn` is true no name or words leave the app. RyukSign gives the shared folder the certificate's own group name, or none, so `SharedGroup.swift` reads it from the app's signature. The widget has to work without it.

The widget shows the game's cover, or its pixel art from `widget-art.ts` as shades in the file, with what's next in a box on it. Pictures never go in the activity's own state, which iOS limits to 4 KB.

## The share sheet of other apps

Press Pause in the share sheet of other apps is a second extension, in `modules/share-in`, added by `plugins/with-share-in.js`. Both extensions are made by `plugins/extension-target.js`. It only passes things on and never shows a game: `Parcel.swift` puts a folder with `item.json` in the app group, or without one on a named clipboard, with short words in the link too. iOS has no official way to open the app from there, so never count on it.

`ShareOpener` looks each time the app comes back and is the only thing that opens `/shared`. `src/domain/files/shared-in.ts` decides whether it is pictures, a link or a note. Its rule for what it takes must leave out backups and Excel files, which open the app by themselves.

## Siri, Shortcuts and the Action button

`modules/app-shortcuts` has two parts. `app/AppShortcuts.swift` has what can be asked for. Xcode only finds that in the app itself, so `plugins/with-app-shortcuts.js` puts it there. Each one leaves a word and the time in UserDefaults and opens the app. `src/state/asked-outside.ts` takes it, waits for the lock and throws away what is older than two minutes, and `SiriOpener` does it. Nothing of the journal goes into the Swift part, so Siri never has any of it. The names are in `src/domain/app/asked-outside.ts` too, for the page `/siri`. Every phrase has to hold the app's name, or iOS ignores it.

## Only in the owner's copies

`isOwnersCopy` in `src/config/app-info.ts` comes from `extra.ownersCopy` in `app.json`. It shows `/move` and `/try-out`, Does it work?. The step `app-store` of `iphone-build.yml` turns it off together with the lookup, so a build for sale has neither. Add what needs a real iPhone to `src/domain/app/try-out.ts`, and take out what was confirmed.

## The lock

`modules/app-lock` is the lock, off until the player turns it on in Options. Its cover is a native window above everything and goes up as the app leaves, so the app switcher shows it too. It asks for Face ID or Touch ID, and iOS offers the passcode after that. Never add a way to be locked out. The choice is `appLock.isOn` in the phone's UserDefaults, not in the journal, and the widget and live timer read the same key.

Whatever starts by itself, such as the microphone or Listen, goes through `whenUnlocked` in `src/state/app-lock.ts`.

On a PC, Windows Hello asks, and `desktop/app/src/lock.rs` puts a page of its own in front of the journal's. It locks at the start and when the window is closed, and not when a game comes to the front. A PC without a PIN opens the app and turns the lock off, so nobody is locked out.

## The text about the microphone

A package set to `microphonePermission: false` takes the text away from every other one, and the app then closes when someone talks. All of them hold the same text, and the IPA build checks it.

## That text must stay

`expo-audio` and `expo-speech-recognition` set the same microphone text in `app.json`. Turning it off in one closes the app when someone talks.

## Game lookup

Game lookup uses the server at `extra.lookupUrl` in `app.json`, and hides when that is empty. It sends the title only when "Look it up" or "Look up a description" is tapped, or for every game without a description when the player starts that in Options, Descriptions. Never call the live server from tests. No key ever goes in the app. The server is described in `docs/GAME-LOOKUP.md`. It keeps a search for 24 hours and an alarm deletes it, in `server/src/store.ts`. When any of that changes, the privacy texts and `docs/APP-STORE.md` change with it.

## Report a problem

`/report` (Report a problem) shows and sends the facts in `src/domain/app/report.ts`: app version and build, phone model and settings. Never add anything from the journal, an error's message, or the phone's own name, which often has a person's name in it. It goes to `extra.reportEmail` in `app.json`, the mailbox Mitch made for the app, or to the share sheet if that is ever empty. `docs/PRIVACY.md` and `docs/APP-STORE.md` name the same address, and a test compares them.

It is public, so never put a personal one there.

## Credits and privacy

Options, About, Credits shows `assets/credits.json`, made by `scripts/credits.py` from what the app really ships. Run it after adding a package, or a test fails. Options, Lock and privacy, Privacy and `docs/PRIVACY.md` hold the same text, and a test compares them. Change both when the app connects somewhere new or asks for something new.

## The slanted font

`scripts/slanted-font.py` makes Slant Pixel 12, the slanted letters, from Fusion Pixel. Run it again if that font changes.
