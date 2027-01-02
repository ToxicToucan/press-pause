# Listen and voices

Read this before changing anything that is read aloud.

## What Listen says

Listen reads the recap aloud with expo-speech, in `src/state/listen/narrator.ts`. `src/domain/listen/narration.ts` writes the words from `buildRecap` and the same visible entries, never from the database. What is said is always on the page too. Voice, speed and how to say names are settings, read by `src/domain/listen/voice.ts`. They change the sound only. The speed is also on the Listen page, behind one button (`SpeedButton`), which Mitch chose so that more of the words show. It changes while it reads.

A manual is read page by page, so its lines grow while it talks. `more` in `useNarrator` allows that: lines added at the end don't stop the voice, and it waits at the end while more are coming. Everywhere else a change still stops it. See [guides.md](guides.md).

Back and forward go 5, 10, 15 or 30 seconds, whatever `listenSkip` says, and `skip.ts` works out where that is. After a pause, Listen goes on from the start of the word it stopped at.

A downloaded voice changes in the middle of a word through `setPlaybackRate`, and the phone's voice says the line again. Apple's rate isn't a plain multiple, so `voiceSpeeds` has measured numbers from `scripts/speech-rates.swift`.

## Voices to download

The first tap on Listen offers a better voice, Phonon or Kokoro. `/voice` has all of them in one list, with Favorites on top and then British men, British women, American men and American women, whoever made the voice. The favorites start with the ones Mitch named. A tap on a voice that isn't there yet gets its download. The downloads themselves, with their speed test and Remove, are in a box below. `src/domain/listen/voice-packs.json` pins each file by address, size and SHA-256. Phonon comes from GitHub and the others from Hugging Face. They stay in the cache folder, and never go in the journal or a backup. When one can't talk, or takes too long, the phone's voice does.

Expo runs the async calls of all modules one after another, so a slow answer from iOS holds up every file too. iOS's list of voices once took minutes, so `patches/` gives that call of `expo-speech` a queue of its own, with `buildFromSource` as for `expo-image-manipulator`, and the voice modules have theirs. Never make a downloaded voice wait for the phone's list of voices, and give each wait in Listen a limit with `withTimeout`.

## Phonon

Phonon runs in `modules/phonon`, on Apple's Core ML and a finished library from its makers (`pods/PhononCore.podspec`). It needs iOS 18 and hides below that. It reads text by itself, so nothing is spelled out for it. After the download it unpacks and compiles once, and `installed.json` lists every file with its size, because iOS may clear some of the cache. Only the 31M size may be used in an app that is sold. After a new version run `scripts/phonon-licenses.py`.

The Windows app has Phonon too, with the same eight speakers, through the makers' own Rust library (`desktop/app/src/voice.rs`). It takes other files, under `pc` in `voice-packs.json`. It uses at most half of the processor, because a game may run beside it. Kokoro would need a second engine, and the speakers of Pocket come in a form that library can't read, so neither is on the PC. A PC may also have voices that send the text away. `speaker` in `narrator.ts` never lets one of those step in.

## Pokka, with Reaper

Pokka runs in `modules/pokka`, through a library in Rust that the folder `pokka` builds on a Mac (`build-ios.sh`, called by `.github/actions/pokka` before every iPhone build). It is a framework beside the app and not inside it, because two libraries in Rust in one program get in each other's way. It runs on the processor alone, and like the others it needs iOS 18. It came from Alter Vox, so a fix in one belongs in the other too. After a change to `Cargo.lock`, run `scripts/pokka-licenses.py` and `scripts/credits.py`.

Reaper and Narrator are Mitch's own voices. They are small files in `assets/voices/pokka`, and `placeOwnVoice` puts one beside the download when it is picked. `pokka/src/finish.rs` can cut a low rumble and make pauses for a voice that asks for it, which none here does. Never commit another person's voice, or one that someone gave for themselves.

Pokka reads whole lines and guesses the time of a word at first, then says it exactly at the end of each sentence.

Pokka learned from sentences, so after a single short word, or a heading such as "Chapter 1", it goes on with words of its own. `pokka/src/alone.rs` says such a word inside a short sentence and keeps only the word, and gives a line without an end mark a full stop.

Its list of English words is in the download, not in this repo. It comes from Misaki, and where Misaki has it from isn't clear. `docs/APP-STORE.md` has that as something to settle before the app is sold.

## Kokoro and Pocket

Kokoro and Pocket run in `modules/more-voices`, on Core ML and iOS 18, each behind the protocol `OpenVoice`. So a phone with iOS 16 or 17 has only its own voice. Their code comes from kokoro-coreml and FluidAudio through `pods/KokoroVoice.podspec` and `pods/PocketVoice.podspec`, which take only the parts that run a voice.

Each is a folder of many files, listed under `files` in `voice-packs.json`, and `voice-files.ts` fetches and checks them, so neither library ever goes online. The phone makes its own version of Kokoro's models once (`compiles`), what arrived is deleted, and `installed.json` lists what has to be there. Pocket runs on the processor, and Kokoro on that and the Neural Engine.

Never use the graphics chip for a voice, because iOS keeps that from an app while the phone is locked, and never take in kokoro-coreml's `E5Runtime.swift`: it uses parts of iOS that the App Store forbids. Never list Pocket's voices Cosette and Jean: they are not for commercial use. To drop an engine, take out its pack, its Swift file, its podspec and its name in `with-voice-engine.js`. `dropOldVoices` then frees its room on the phone.

Mitch took Qwen3 out after trying it: it sighs and laughs where the text has nothing. Ming stays out: it needs the graphics chip, and it isn't clear that its voices may be used in a paid app.

## Speakers and British ones

Every voice can be heard before it is downloaded: a new speaker in `voice-packs.json` needs a short recording in `assets/voices/samples`, listed in `src/state/listen/voice-samples.ts`. Mitch wants many engines and voices to choose from, British ones first of all, but only with a license for a paid app and quick enough on the iPhone Duo. `src/domain/listen/british.ts` turns American sounds into British ones by rules, for Kokoro's British speakers.

Add words it gets wrong to `known` there, and never a word list whose origin isn't clear.

## What is written and what is said

`spoken.ts` changes how things are said, never what the page shows: `$3.50`, dates, times, `17/20`, `lvl 12`, short forms. `same-spelling.ts` picks between two ways to say one word, such as "read" or "wind", for Kokoro. Add a line to `tests/spoken.test.ts` for each mistake that is found. `speechOf` in `speech.ts` does that together with the names from How to say it, and remembers which written word each spoken one came from. A downloaded voice gets these words. The phone's own voice does too.

## The word being said

The word that is said is lit on the page. `narrator.ts` knows the time of each word and `lit-word.ts` tells the page, which asks only while a line is on it. Where the times come from depends on the voice:

- Kokoro and Pokka say them.
- Phonon and Pocket don't. `word-light.ts` works them out from the sound: loud and quiet parts against how long each word should take. Over 64 recordings of Phonon in Alter Vox, half of the words were within 0.04 seconds and 97 of 100 within 0.16. Pocket wasn't measured.
- The phone's voice tells through `onBoundary`.
- The Windows app gives no times yet, so there only the line is marked.

`tests/word-times.test.ts` and `tests/word-light.test.ts` check it.

## The page follows the voice

A page that is read aloud scrolls by itself, so the line that is said stays in sight with lines before and after it. `useFollowLine` in `follow-line.ts` does it for the Listen page, for notes and in Notepad mode, and `scrollToFollow` in `boxes.ts` decides how far. It moves only once a line gets close to the end of the page, and waits while a finger moves the page. When the player scrolls away from the line, the page stays where they are, and follows again once the line is back in sight. A sentence inside a paragraph has no place of its own on the screen, so its letters say about where it is. The play buttons stay on top, through `tabs` of `Screen`.

## From text to sounds

For Kokoro the app turns text into sounds itself: `read-aloud.ts` spells out numbers, `voice-sounds.ts` looks words up, and `letter-sounds.ts` guesses the rest, so no name is skipped. It takes at most 126 sounds at a time, and a speaker has a style for each length, in `assets/voices`. Never add espeak, its word lists, or a package that has them. They are GPL.

## While the phone is locked

`modules/listen-controls` keeps Listen going while the phone is locked. The lock screen only ever says Recap, or Journal for a page that is read (`lockScreenTitles`), and how far along it is. Both modules are missing in Expo Go and tests, so the app has to work without them. The phone's sound is started and stopped in a line of its own there, never on the main queue, because iOS can take a while for it and the screen would stand still.

## When no voice answers

The page says so and keeps its button: Try again on the Listen page, the speaker elsewhere. A voice can be busy for a moment, so never hide the way to start it.

## The voice test app

`tools/voice-test` is a small app of its own that times voices for Listen on a real iPhone, with its own app ID. It never ships with Press Pause. The `voice-test` label builds it.
