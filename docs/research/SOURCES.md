# Sources

**The current source list.** Mitch supplied it on 22 December 2026, and it replaces [SUPPLIED-RESEARCH.md](SUPPLIED-RESEARCH.md) as the place to start. The wording and links are from Mitch's file. The **Tasks** and **Status** lines were added to match brief v2.4, because the file was written against v2.2.

[The brief](../BRIEF.md) and its task IDs are the source of truth. Start with the first four references for M0. Use later sources when a task calls for them. The smaller launch stays as it is, including basic backup (M1-69). Catalog lookup (M2-28), guided interviews (M2-27) and custom achievements (M2-30) stay after launch unless Mitch reorders them.

What we learn from these goes in [COMPETITORS.md](COMPETITORS.md). A link here does not mean anyone has checked its terms or tried the app.

## 1. Competitors and design references

- **Checkpointr.** Study checkpoint entry, next-step reminders, return flow, library imports and desktop companion. Count required fields before a player can save a thought.
  - **Tasks:** M0-06, M0-08, M0-09. Library imports M4-47, desktop companion M4-48
  - https://checkpointr.com/
  - https://checkpointr.com/features
  - https://checkpointr.com/help

- **Checkpoint – Game Progress Log.** A separate iPhone app. Benchmark the simplest useful combination of stopping point, tasks, notes and links. Look at what is visible immediately on reopening.
  - **Tasks:** M0-06 to M0-09, M1-20
  - https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117

- **QuestBuddy.** Study game-specific sections, NPCs, lore, checkable entries and progress rings. Compare with a single editable counter shared across a group, location and dashboard.
  - **Tasks:** M1-12, M1-13, M1-14, M1-15
  - https://apps.apple.com/us/app/questbuddy/id6761745831

- **LastSave for Windows.** Study automatic session capture, overlays, screenshots, desktop library and backlog. Compare recording during play with prompting after a session.
  - **Tasks:** M4-48, M5-54
  - https://lastsave.app/
  - https://lastsaveapp.itch.io/lastsave

- **Questbook.** Study guides, maps, screenshots and notes. Test whether a player can switch to a reference and back without losing the draft or reading position.
  - **Tasks:** M1-22, M3-36, M3-42
  - https://apps.apple.com/us/app/questbook-game-guides/id6824543551

- **Gamepanion.** Study how spoiler rules apply to quests, items, notes and progress totals. Use the design documentation as a reference. Check our own search, narration and notifications for leaks.
  - **Tasks:** M1-23, M2-61, M4-52
  - https://docs.gamepanion.app/
  - https://docs.gamepanion.app/values/
  - https://docs.gamepanion.app/adr/0017-the-name-gamepanion/

- **Save Slot.** Study adding a game from a shared clip, handling uncertain matches and keeping a wishlist useful with completion indicators hidden.
  - **Tasks:** M3-42, M1-17, M1-16
  - https://apps.apple.com/us/app/save-slot-game-backlog/id6809217703

- **NextSave.** Study interactive collectibles and achievement guides. Compare visible progress with unknown or deliberately concealed totals.
  - **Tasks:** M1-15, M1-16, M4-46, M5-57
  - https://nextsave.gg/
  - https://nextsave.gg/about

- **Pause Menu.** Compare library layouts, game lists and profile navigation. Include its use of “Press pause” in the branding review. Social features are low priority.
  - **Tasks:** M0-03, M0-05. Name review M2-33
  - **Status:** Its App Store subtitle is "Press pause. Find your people." See the naming watch in [COMPETITORS.md](COMPETITORS.md).
  - https://pausemenu.app/en-US/about
  - https://apps.apple.com/us/app/pause-menu/id6781281375

- **LASTSAVE.gg.** Independent from LastSave for Windows. Study story checkpoint selection, narrated recaps and spoiler boundaries. Consider a user-selected external link first. No partnership, API or content rights have been established. Distinguish the Silent Hill 2 remake from the original.
  - **Tasks:** M1-22, M4-66, M4-67
  - https://lastsave.gg/
  - https://lastsave.gg/about
  - https://lastsave.gg/how-its-made
  - https://lastsave.gg/silenthill2

## 2. How to evaluate the interfaces

Use original layouts, assets and copy. For each relevant product, record what the source actually shows, one useful pattern, one potential problem and a test for that problem. Identify the evidence as listing, documentation, screenshot, video or hands-on use. Never report untested friction as fact.

These five tests have their own letters. They are not cases A to S in section 7 of the brief.

- **A.** Save “Weird door behind waterfall” from the game screen. Aim for two taps plus typing. Interrupt and return to the draft. *Tasks: M0-06.*
- **B.** Add “Spider Faces” at 17/? with a reminder at 20. Add a maximum of 100 later. Link the same objective to a location. Enter 21, undo and correct to 20. Check for duplicate reminders or counts. *Tasks: M1-13, M1-14, M1-15.*
- **C.** After a long break, recover the last location, next action and unresolved clue from one screen. Compare a cover-first layout against a compact recap-first layout. *Tasks: M0-09.*
- **D.** Listen to the recap with a future reward hidden. Check speech, transcript, search, lock-screen metadata and progress indicators. *Tasks: M2-61, M2-62, M1-23.*
- **E.** Connect two character portraits with a string. Compare dragging with tap-to-select. Link a map pin to the waterfall door and navigate both ways. *Tasks: M3-35, M3-36.*

Record elapsed time, taps, required fields, mistakes, backtracking, privacy failures and data loss. Label unavailable tests explicitly. Link each recommendation to the corresponding task ID.

## 3. M0: Windows development and iPhone testing

- **Expo Go and development server.** Keep the initial build free. Check the SDK supported by the installed iPhone client. Test offline journal operations separately from a cold launch without the development server.
  - **Tasks:** M0-01, M0-02, M0-09
  - **Status:** The app is on Expo SDK 58. [TESTING.md](../TESTING.md) separates offline use from a cold start, and says which one needs our own build.
  - https://docs.expo.dev/
  - https://docs.expo.dev/get-started/set-up-your-environment/
  - https://docs.expo.dev/get-started/start-developing/
  - https://docs.expo.dev/troubleshooting/development-server-connection/
  - https://docs.expo.dev/develop/development-builds/introduction/
  - https://docs.expo.dev/develop/development-builds/faq/

- **React Native, TypeScript and SQLite.** Build screens, typed domain rules, durable local storage, migrations and recovery tests.
  - **Tasks:** M0-01, M0-02
  - https://reactnative.dev/
  - https://www.typescriptlang.org/
  - https://docs.expo.dev/versions/latest/sdk/sqlite/
  - https://sqlite.org/

## 4. Voice mode and Apple integration

- **Expo Speech.** Prototype local text-to-speech and check silent mode on a real phone. This is speech output. Test microphone transcription separately.
  - **Tasks:** M2-61, M2-63
  - https://docs.expo.dev/versions/latest/sdk/speech/

- **Downloaded voices for Listen.** Small voices that run on the phone. Kokoro, Phonon 31M and Pocket TTS are offered. Qwen3-TTS is not: it kept up on an iPhone Duo, but it added sighs and laughs that aren't in the text. Ming is not either: it needs the graphics chip, which iOS keeps from an app while the phone is locked, and it isn't clear that its voices may be used in a paid app. Phonon's larger sizes are not for commercial use, and espeak's word lists are GPL, so neither is used.
  - **Tasks:** M2-63, M3-101, M3-102
  - **Status:** All ran on a computer. Phonon, Kokoro and Pocket also read in the app on a simulator. A small test app timed all of them on an iPhone Duo. Listen on a real iPhone was tried with an older build.
  - https://huggingface.co/hexgrad/Kokoro-82M
  - https://huggingface.co/gradium/phonon-31m-en
  - https://github.com/gradium-ai/xn-ptts
  - https://huggingface.co/kyutai/pocket-tts
  - https://github.com/FluidInference/FluidAudio
  - https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice (not offered)
  - https://github.com/argmaxinc/argmax-oss-swift (runs Qwen3 in the test app)
  - https://huggingface.co/KittenML/kitten-tts-micro-0.8 (no longer offered)
  - https://github.com/mattmireles/kokoro-coreml
  - https://github.com/Kyubyong/g2p

- **Apple speech recognition and synthesis.** Evaluate dictation, locale availability, voice previews and pronunciation. Keep Siri invocation separate from narration voice selection.
  - **Tasks:** M2-26, M2-63
  - https://developer.apple.com/documentation/speech
  - https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer/

- **Audio sessions, playback and controls.** Verify screen lock, interruptions, Bluetooth, headphones disconnecting and safe resume on a physical device.
  - **Tasks:** M2-62, M3-64
  - https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/playback
  - https://developer.apple.com/documentation/mediaplayer/mpremotecommandcenter

- **Siri, shortcuts and share extensions.** Test Play Recap, capture, end session and Safari reference sharing. Test whether “Press Pause” conflicts with a playback command.
  - **Tasks:** M3-43, M3-65. Share sheet M3-82
  - **Status:** The clash with the playback command is a guess until someone tests it.
  - https://developer.apple.com/documentation/appintents
  - https://developer.apple.com/documentation/appintents/app-shortcuts
  - https://developer.apple.com/documentation/appintents/audioplaybackintent
  - https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html

## 5. Metadata, artwork and wikis

- **IGDB.** Investigate permissions early. Evaluate covers, portraits, regional editions, original titles, attribution and caching. Preserve custom entries and artwork.
  - **Tasks:** M2-28, after launch
  - **Status:** First look done on 22 December 2026, see [the findings](https://claude.ai/artifact/EJrHK4dXvVaUBPhmavcBsj). Nobody has applied for access, and applying needs Mitch.
  - https://www.igdb.com/api
  - https://api-docs.igdb.com/
  - https://www.igdb.com/partners

- **RAWG.** Compare alternative coverage, license, fees and attribution.
  - **Tasks:** M2-28, after launch
  - https://rawg.io/apidocs
  - https://rawg.io/tos_api

- **SteamDB.** Study metadata presentation and external links. Do not scrape.
  - **Tasks:** M2-28, M1-22
  - https://steamdb.info/
  - https://steamdb.info/faq/

- **Fandom, wiki.gg and MediaWiki.** Start with direct links. Verify automated access, text, images, attribution, commercial use and AI processing separately for each source before importing.
  - **Tasks:** M1-22, M4-44, M4-45
  - https://www.fandom.com/
  - https://support.fandom.com/hc/en-us/articles/360035075654-I-want-to-reuse-text-or-images-from-a-Fandom-wiki
  - https://wiki.gg/
  - https://support.wiki.gg/wiki/Automation_policy
  - https://www.mediawiki.org/wiki/API:Main_page

- **Guide references.** Support bookmarks, language preferences, Japanese resources, video timestamps and user-specified links. Hide revealing page titles until requested.
  - **Tasks:** M1-22, M1-23, M4-44
  - https://gamefaqs.gamespot.com/
  - https://strategywiki.org/
  - https://steamcommunity.com/
  - https://www.youtube.com/

## 6. Desktop, achievements and sync

- **Playnite.** Prototype read-only library imports, game ID matching, session events and optional end-of-session prompts. Test importing twice.
  - **Tasks:** M4-47, M4-48
  - https://playnite.link/
  - https://github.com/JosefNemec/Playnite
  - https://api.playnite.link/
  - https://api.playnite.link/docs/tutorials/extensions/library.html
  - https://api.playnite.link/docs/tutorials/extensions/genericPlugins.html

- **RetroAchievements.** Investigate permitted read-only progress, Hardcore and Softcore, rate limits, secret achievements and local objective linking. Keep custom goals independent.
  - **Tasks:** M4-46
  - https://retroachievements.org/
  - https://api-docs.retroachievements.org/
  - https://api-docs.retroachievements.org/getting-started
  - https://api-docs.retroachievements.org/v1/get-game-info-and-user-progress

- **Tauri and Supabase.** Evaluate desktop packaging and optional cloud sync after local backup works. Test conflicting offline edits and cancellation.
  - **Tasks:** M5-54, M5-55
  - https://tauri.app/
  - https://supabase.com/
  - https://supabase.com/docs

## 7. Optional AI

- **Apple Foundation Models, Ollama, LM Studio and llama.cpp.** Evaluate local note extraction and summarization before hosted inference.
  - **Tasks:** M4-49, M4-50, M4-51
  - https://developer.apple.com/foundation-models-framework/
  - https://ollama.com/
  - https://lmstudio.ai/
  - https://github.com/ggml-org/llama.cpp

- **Claude, OpenAI, Gemini and OpenRouter.** Compare authorization, credentials, costs, privacy and model quality for structured notes, cited answers and progressive hints. Verify current rates and store terms before implementation. Keep core features available locally. Never send concealed fields or unapproved journal text.
  - **Tasks:** M4-49, M4-51, M4-52, M5-59
  - https://platform.claude.com/docs/
  - https://platform.claude.com/docs/en/about-claude/pricing
  - https://developers.openai.com/api/docs/
  - https://developers.openai.com/api/docs/pricing
  - https://ai.google.dev/
  - https://ai.google.dev/gemini-api/docs/pricing
  - https://openrouter.ai/docs/api-reference/authentication

## 8. Release and brand review

- **Apple and Expo.** Verify signing, current submission and review rules, metadata, privacy, payment and third-party permissions before release.
  - **Tasks:** M2-32, M2-33. Payments M5-59
  - https://docs.expo.dev/submit/ios/
  - https://developer.apple.com/app-store/review/guidelines/
  - https://developer.apple.com/app-store/product-page/
  - https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/
  - https://developer.apple.com/app-store/small-business-program/
  - https://developer.apple.com/programs/

- **Google Play.** Check current account and testing requirements when Android work begins.
  - **Tasks:** M5-53
  - https://support.google.com/googleplay/android-developer/
  - https://support.google.com/googleplay/android-developer/answer/14151465

- **USPTO.** Check Press Pause and PressPause, similar names and related goods. Investigate earlier marketplace use separately. The name remains provisional.
  - **Tasks:** M2-33
  - https://tmsearch.uspto.gov/
  - https://www.uspto.gov/trademarks/search/federal-trademark-searching
  - https://www.uspto.gov/trademarks/search/likelihood-confusion
