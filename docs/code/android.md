# Android

Read this before changing anything that is only for Android, or before adding a module in Swift. It is the same app from the same code. Never change how the iPhone app behaves to make something fit Android.

## How it differs

`src/config/phone.ts` has `isAndroid` and `phoneName`, for words and habits that differ. Room is still measured in `src/theme/layout.ts`, never asked of the phone.

| On the iPhone | On Android |
|---|---|
| Timer in the Island and on the Lock Screen | A silent notification with a running clock, in `SessionNotice.kt`. From Android 16 on it may stand beside the clock |
| Home Screen widget | The same picture and words. It says Playing or Paused without the time, because the whole widget is one drawing |
| Face ID, Touch ID or passcode | Fingerprint, face or the screen lock |
| Small sounds, sharing into the app, Markdown while typing | The same |
| Shortcuts for a voice memo | Voice memo in the menu of the app's icon |
| Back in the strip or on the page | Android's own Back too, with `useBackKey` |
| Phonon, Kokoro and Pocket for Listen | Only the phone's own voices. Those that need the internet are left out, because the words would go to Google |
| Names from a picture | Missing |
| The vault switch for Obsidian | Missing. The ZIP is there |
| Manuals and guides, also PDFs from other apps | The same. Finding a word in a PDF needs Android 15, and the button is missing before that. Links inside a PDF do nothing. Making a note of a PDF, hearing it and two pages side by side are missing |
| Photos album | Missing |
| Listen's buttons on the lock screen | Missing |

What is missing hides by itself, because the app asks for each module with `requireOptionalNativeModule`.

## Code

Kotlin is in the `android` folder of a module, beside `ios`, under the same name and with the same functions, so nothing in `src` has to know which one answers. A module without that folder isn't in the Android app.

- **Back.** `useBackKey` closes what is open. What says so with `useStripBack` has it already. A `Modal` needs `onRequestClose`. Something new that opens inside a page needs one of the three, or Back leaves the page with it.
- **The lock** hears of the app from `AppLockPackage`, before JavaScript runs. `appLock` / `isOn` in SharedPreferences is read by `modules/glance` too, so never rename it.
- **Fonts.** The widget and the page over a locked app find the app's fonts by the names the build gives their files, such as `assets_fonts_departuremonoregular`. When a font file moves, change it there.
- **The text box** draws the same numbers from `looksOf` as the one on the iPhone. `pressEnter` is there a third time, and all three have to agree.
- **PDFs.** Android only turns a page into a picture, so `PdfPagesView.kt` does the scrolling and pinching, and keeps pictures only of the pages in view and the ones beside them. A PDF from another app comes through `modules/share-in` and waits in `Inbox`, where the iPhone puts one too.
- **Permissions.** `blockedPermissions` in `app.json` takes out what packages ask for and the app doesn't need, such as all photos. The picker needs none.
- Privacy says something else in some lines: `onAndroid` in `src/domain/app/privacy.ts`, and the end of `docs/PRIVACY.md`.

## Building and testing

`.github/workflows/android-build.yml` runs by label. `android-check` builds the app, taps through it on an emulator with `scripts/android-tour.py` and prints its screens in the log. `build-apk` makes the file for a phone and puts it in a draft release.

- An emulator never counts as a check on a real phone.
- `package` in `app.json` can't change once the app is in a store or on someone's phone with a journal in it.
- The file is signed with the test key that comes with Expo, which everyone has. It is for trying the app only. A version from Google Play is signed with another key and can't install over it, so a journal moves with a backup file.
