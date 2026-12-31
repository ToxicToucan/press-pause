# Listen and voices

Read this before changing anything that is read aloud.

## What Listen says

Listen reads the recap aloud with expo-speech, in `src/state/listen/narrator.ts`. `src/domain/listen/narration.ts` writes the words from `buildRecap` and the same visible entries, never from the database. What is said is always on the page too. Voice, speed and how to say names are settings, read by `src/domain/listen/voice.ts`. They change the sound only. The speed is also on the Listen page and changes while it reads.

A downloaded voice changes in the middle of a word through `setPlaybackRate`, and the phone's voice says the line again. Apple's rate isn't a plain multiple, so `voiceSpeeds` has measured numbers from `scripts/speech-rates.swift`.

## Voices to download

The first tap on Listen offers a better voice, Phonon or Kokoro, and `/voice` has all of them, to add, switch or remove. `src/domain/listen/voice-packs.json` pins each file by address, size and SHA-256. Phonon comes from GitHub and the others from Hugging Face. They stay in the cache folder, and never go in the journal or a backup. When one can't talk, or takes too long, the phone's voice does.

Expo runs the async calls of all modules one after another, so a slow answer from iOS holds up every file too. iOS's list of voices once took minutes, so `patches/` gives that call of `expo-speech` a queue of its own, with `buildFromSource` as for `expo-image-manipulator`, and the voice modules have theirs. Never make a downloaded voice wait for the phone's list of voices, and give each wait in Listen a limit with `withTimeout`.

## Phonon

Phonon runs in `modules/phonon`, on Apple's Core ML and a finished library from its makers (`pods/PhononCore.podspec`). It needs iOS 18 and hides below that. It reads text by itself, so nothing is spelled out for it. After the download it unpacks and compiles once, and `installed.json` lists every file with its size, because iOS may clear some of the cache. Only the 31M size may be used in an app that is sold. After a new version run `scripts/phonon-licenses.py`.

The Windows app has Phonon too, with the same eight speakers, through the makers' own Rust library (`desktop/app/src/voice.rs`). It takes other files, under `pc` in `voice-packs.json`. It uses at most half of the processor, because a game may run beside it. Kokoro would need a second engine, and the speakers of Pocket come in a form that library can't read, so neither is on the PC. A PC may also have voices that send the text away. `speaker` in `narrator.ts` never lets one of those step in.

## Kokoro and Pocket

Kokoro and Pocket run in `modules/more-voices`, on Core ML and iOS 18, each behind the protocol `OpenVoice`. So a phone with iOS 16 or 17 has only its own voice. Their code comes from kokoro-coreml and FluidAudio through `pods/KokoroVoice.podspec` and `pods/PocketVoice.podspec`, which take only the parts that run a voice.

Each is a folder of many files, listed under `files` in `voice-packs.json`, and `voice-files.ts` fetches and checks them, so neither library ever goes online. The phone makes its own version of Kokoro's models once (`compiles`), what arrived is deleted, and `installed.json` lists what has to be there. Pocket runs on the processor, and Kokoro on that and the Neural Engine.

Never use the graphics chip for a voice, because iOS keeps that from an app while the phone is locked, and never take in kokoro-coreml's `E5Runtime.swift`: it uses parts of iOS that the App Store forbids. Never list Pocket's voices Cosette and Jean: they are not for commercial use. To drop an engine, take out its pack, its Swift file, its podspec and its name in `with-voice-engine.js`. `dropOldVoices` then frees its room on the phone.

Mitch took Qwen3 out after trying it: it sighs and laughs where the text has nothing. Ming stays out: it needs the graphics chip, and it isn't clear that its voices may be used in a paid app.

## Speakers and British ones

Every voice can be heard before it is downloaded: a new speaker in `voice-packs.json` needs a short recording in `assets/voices/samples`, listed in `src/state/listen/voice-samples.ts`. Mitch wants many engines and voices to choose from, British ones first of all, but only with a license for a paid app and quick enough on the iPhone Duo. `src/domain/listen/british.ts` turns American sounds into British ones by rules, for Kokoro's British speakers.

Add words it gets wrong to `known` there, and never a word list whose origin isn't clear.

## From text to sounds

For Kokoro the app turns text into sounds itself: `read-aloud.ts` spells out numbers, `voice-sounds.ts` looks words up, and `letter-sounds.ts` guesses the rest, so no name is skipped. It takes at most 126 sounds at a time, and a speaker has a style for each length, in `assets/voices`. Never add espeak, its word lists, or a package that has them. They are GPL.

## While the phone is locked

`modules/listen-controls` keeps Listen going while the phone is locked. The lock screen only ever says Recap, or Journal for a page that is read (`lockScreenTitles`). Both modules are missing in Expo Go and tests, so the app has to work without them.

## The voice test app

`tools/voice-test` is a small app of its own that times voices for Listen on a real iPhone, with its own app ID. It never ships with Press Pause. The `voice-test` label builds it.
