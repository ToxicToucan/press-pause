> **Replaced by [SOURCES.md](SOURCES.md), which is the current list. Kept for its extra detail.** Its section 12 colors are out of date: the current look is in [THEMES.md](../design/THEMES.md).
>
> **Supplied by Mitch on 22 December 2026. Written by ChatGPT, and Mitch has not reviewed it.**
> Treat it as research leads and design direction, not as verified facts. Where it differs from [the brief](../BRIEF.md) or [the plan](../PLAN.md), those win. Copied from Mitch's message, with only the blank lines tidied. What we find when we check goes in [COMPETITORS.md](COMPETITORS.md).

# PRESS PAUSE — Research Sources & Development References

## Project Identity

Current preferred working title:
Press Pause – Game Journal

App Store subtitle:
Video Game Tracker & Backlog

Tagline:
Life happens. Press Pause.
Pick up where you left off.

Previous working titles:
- Last Save
- Waymark

The existing development specification may still reference Last Save.
Treat Press Pause as the current preferred branding direction,
pending final availability and trademark research.

---

# 1. PURPOSE OF THIS RESEARCH

We want to study existing applications, identify successful design
patterns, evaluate usability shortcomings and develop an original
application that improves upon existing workflows.

We are particularly interested in:

- Navigation and information architecture
- Game library presentation
- Journal entry workflows
- Minimizing unnecessary taps
- Quick capture during gameplay
- Voice-first interaction
- Character and item databases
- Interconnected discoveries
- Editable progress counters
- Relationship diagrams
- Interactive mapping
- Spoiler-conscious interfaces
- Personalized session recaps
- Backlog organization
- Accessibility and customization

Study competitors throughout development, particularly before
implementing comparable features.

Use existing products as functional and usability references.
Develop original layouts, visual assets, branding, copy and code.

Distinguish verified functionality from marketing claims,
screenshots, assumptions and firsthand usability observations.

Do not claim to have tested an application if you have only
reviewed its website or documentation.

---

# 2. PRIMARY COMPETITORS

## LastSave

https://lastsave.app/
https://lastsaveapp.itch.io/lastsave

Windows gaming library, backlog manager, launcher and journal.

Study:
- Game library layouts
- Automatic session tracking
- Desktop overlays
- Screenshot organization
- Automatic journal entries
- Local storage
- Game importing
- Backlog management
- Desktop navigation

Evaluate:
- How easily users can record information while playing.
- Whether automatic tracking reduces unnecessary work.
- How effectively historical sessions are presented.
- Which desktop workflows could translate to mobile.

This product is also a naming consideration because our previous
working title was Last Save.

## Checkpointr

https://checkpointr.com/
https://checkpointr.com/features
https://checkpointr.com/help

One of our most relevant direct competitors.

Study:
- Mid-game checkpoints
- Where-you-left-off functionality
- Next-step reminders
- Game library synchronization
- Backlog organization
- Achievement tracking
- Gaming statistics
- Mobile navigation
- PC companion integration
- Quest Lines

Evaluate:
- Number of interactions required to create a checkpoint.
- Whether users must complete unnecessary fields.
- How quickly returning players can recover context.
- Whether the interface becomes cluttered.
- Opportunities for deeper interconnected journal entries.

## Checkpoint — Game Progress Log

https://apps.apple.com/us/app/checkpoint-game-progress-log/id6766421117

A separate application from Checkpointr.

Study:
- Minimalist gaming journal design
- Simple progress recording
- Objectives
- Session notes
- External links
- Returning to previously played games

Use this as a benchmark for our Simple View.

Our basic journal workflow should remain approachable even as
advanced functionality expands.

## QuestBuddy

https://apps.apple.com/us/app/questbuddy/id6761745831

Study:
- Custom game sections
- NPC organization
- Item tracking
- Lore sections
- Location organization
- Progress rings
- Checkable objectives
- Color-coded categories

Evaluate:
- How easily information can be interconnected.
- Whether a single objective can belong to multiple records.
- Whether progress indicators communicate useful information.
- Whether users can quickly edit counters and unknown totals.

## Questbook — Game Guides

https://apps.apple.com/us/app/questbook-game-guides/id6824543551

Study:
- Walkthrough organization
- External references
- Map storage
- Screenshot integration
- Personal notes
- Switching between guides and journal entries
- Cross-device workflows

Evaluate opportunities to improve reference management while
preserving spoiler protection.

## Gamepanion

https://docs.gamepanion.app/
https://docs.gamepanion.app/values/
https://docs.gamepanion.app/adr/0017-the-name-gamepanion/

Particularly relevant to our spoiler protection architecture
and conversational assistance.

Study:
- Quest progression
- Item knowledge
- Player knowledge boundaries
- Spoiler classification
- Information visibility
- Context-aware assistance
- Documented architectural decisions

Investigate implementing a centralized visibility system that
protects information across:

- Search
- Recaps
- Notifications
- AI assistance
- Character profiles
- Item profiles
- Maps
- Achievement descriptions
- Completion percentages
- Voice narration
- Relationship diagrams
- Widgets
- Exports

Hidden information must remain excluded from ordinary AI context
and voice output until explicitly revealed.

## Save Slot — Game Backlog

https://apps.apple.com/us/app/save-slot-game-backlog/id6809217703

Study:
- Adding games through the system share sheet
- Discovering games through shared links
- Low-friction wishlist management
- Minimal onboarding
- Account-free interaction
- Backlog presentation

Consider allowing users to share a trailer, storefront link,
YouTube video or supported social media post directly into
their gaming library.

## NextSave

https://nextsave.gg/
https://nextsave.gg/about

Study:
- Collectible tracking
- Achievement checklists
- Interactive completion guides
- Visual progress indicators

Evaluate opportunities for community-created completion templates,
user-defined objectives and spoiler-conscious collectibles.

## Pause Menu

https://pausemenu.app/en-US/about
https://apps.apple.com/us/app/pause-menu/id6781281375

Study:
- Gaming profiles
- Game discovery
- Library presentation
- List management
- Visual identity
- Community functionality

This application also uses the phrase "Press pause" in its
marketing. Consider this during branding research.

Social networking is currently a low priority for our application.

---

# 3. STORY RECAP RESEARCH AND POTENTIAL PARTNERSHIP

## LASTSAVE.gg

https://lastsave.gg/
https://lastsave.gg/about
https://lastsave.gg/how-its-made

Example game page:
https://lastsave.gg/silenthill2

This is a separate product from LastSave.app.

Study:
- Narrated story recaps
- Story progression mapping
- Spoiler-conscious checkpoint selection
- Quest-based stopping points
- Restricting AI context to previously experienced events
- Short-form narrative summaries
- Returning players to unfinished games

Potential integration levels:

Level 1:
Direct reference links to appropriate game pages.

Level 2:
Authorized deep linking and checkpoint selection.

Level 3:
Licensed API integration, embedded recaps, audio playback
and possible commercial partnership.

No partnership, API access or redistribution permission has
been established.

Do not assume permission to scrape, reproduce, cache, embed,
redistribute or commercially incorporate their content.

Do not contact the developer without my authorization.

Our own personal journal recap system must operate independently.

Our intended recap options include:

- Quick Refresher
- Where Was I?
- Story So Far
- Unfinished Objectives
- Unresolved Discoveries
- Character Refresher
- Full Playthrough Retrospective
- Complete Refresher
- Optional authorized external recap

Personal journal information and externally sourced information
must remain distinguishable.

---

# 4. GAME METADATA AND ARTWORK

## IGDB

https://www.igdb.com/api
https://api-docs.igdb.com/
https://www.igdb.com/partners

Preferred initial candidate for automatic game metadata.

Investigate:

- Game titles
- Original titles
- Alternative names
- Release dates
- Regional releases
- Platforms
- Genres
- Developers
- Publishers
- Cover artwork
- Screenshots
- Character information
- Character portraits
- Game relationships
- Remakes and remasters

Verify commercial partnership requirements, attribution,
artwork permissions, caching restrictions and API limits.

Preserve manual entry and custom artwork regardless of provider
availability.

## RAWG

https://rawg.io/apidocs
https://rawg.io/tos_api

Alternative metadata provider.

Compare coverage, pricing, licensing, older game support,
Japanese releases and API limitations against IGDB.

## SteamDB

https://steamdb.info/
https://steamdb.info/faq/

Use as a reference for metadata organization, game information
presentation and external linking.

SteamDB prohibits automated scraping.

Do not build an unauthorized scraper.

---

# 5. WIKIS, GUIDES AND EXTERNAL REFERENCES

## Fandom

https://www.fandom.com/
https://support.fandom.com/hc/en-us/articles/360035075654-I-want-to-reuse-text-or-images-from-a-Fandom-wiki

## Wiki.gg

https://wiki.gg/
https://support.wiki.gg/wiki/Automation_policy

## Other reference sources

https://www.mediawiki.org/wiki/API:Main_page
https://gamefaqs.gamespot.com/
https://strategywiki.org/
https://steamcommunity.com/
https://www.youtube.com/

Also support independent game wikis, Japanese-language wikis,
personal websites and user-defined URLs.

Initial functionality:

- Assign preferred wikis to individual games.
- Support multiple reference websites.
- Open direct character, item and location articles.
- Create contextual search links.
- Store bookmarks.
- Save video timestamps.
- Associate references with journal entries.
- Support user-provided URLs.
- Warn before opening potentially spoiler-heavy external pages.

Future functionality where authorized:

- Character name matching
- Alternative names
- Character portrait retrieval
- Item autofill
- Item statistics
- Selective wiki importing
- Spoiler-sensitive individual fields
- Source attribution
- Progressive knowledge profiles

Review text licensing, image licensing, automated access policies,
commercial use and AI processing permissions independently.

A publicly accessible webpage does not automatically authorize
automated extraction or redistribution.

---

# 6. DESKTOP AND ACHIEVEMENT INTEGRATIONS

## Playnite

https://playnite.link/
https://github.com/JosefNemec/Playnite
https://api.playnite.link/
https://api.playnite.link/docs/tutorials/extensions/library.html
https://api.playnite.link/docs/tutorials/extensions/genericPlugins.html

Investigate:

- Read-only library importing
- Game metadata
- Categories
- Ownership information
- Platform information
- Playtime
- Completion status
- Game start and stop events
- Automatic session duration
- Desktop quick capture
- End-of-session journal prompts
- Automatic recap suggestions
- Offline synchronization queues

Avoid modifying the user's Playnite database directly.

Preserve manual corrections and prevent duplicate imports.

## RetroAchievements

https://retroachievements.org/
https://api-docs.retroachievements.org/
https://api-docs.retroachievements.org/getting-started
https://api-docs.retroachievements.org/v1/get-game-info-and-user-progress

Investigate:

- Achievement importing
- Earned achievements
- Achievement descriptions
- Hardcore and Softcore progress
- Unlock dates
- Completion percentages
- Achievement badges
- Creating personal objectives from achievements
- Spoiler-hidden achievement information

Respect API restrictions, credentials, caching requirements,
rate limits and commercial usage permissions.

Personal achievements must remain separate from official
platform achievements.

Future integrations may include Steam, PlayStation and Xbox,
subject to authorized access.

---

# 7. MOBILE APPLICATION DEVELOPMENT

## Expo

https://docs.expo.dev/
https://docs.expo.dev/get-started/set-up-your-environment/
https://docs.expo.dev/develop/development-builds/introduction/
https://docs.expo.dev/develop/development-builds/faq/
https://docs.expo.dev/submit/ios/

## React Native

https://reactnative.dev/

## TypeScript

https://www.typescriptlang.org/

## SQLite

https://docs.expo.dev/versions/latest/sdk/sqlite/
https://sqlite.org/

## Expo Speech

https://docs.expo.dev/versions/latest/sdk/speech/

## Development requirements

My primary development environment is Windows.
I have an iPhone available for physical testing.

The first milestone must be compatible with Expo Go wherever
technically feasible.

Avoid requiring:

- A Mac purchase
- Paid Apple Developer membership during initial prototyping
- Custom native builds during M0
- Mandatory cloud infrastructure
- Paid AI APIs
- Mandatory accounts

Prioritize testing SQLite persistence, game management,
discoveries, objectives, session memory and basic narration.

Evaluate native development builds when additional functionality
genuinely requires them.

---

# 8. APPLE NATIVE FEATURES AND VOICE MODE

## App Intents and Siri

https://developer.apple.com/documentation/appintents
https://developer.apple.com/documentation/appintents/app-shortcuts
https://developer.apple.com/documentation/appintents/audioplaybackintent

## Speech synthesis

https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer/

## Background playback

https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/playback

## Remote playback controls

https://developer.apple.com/documentation/mediaplayer/mpremotecommandcenter

## Apple Foundation Models

https://developer.apple.com/foundation-models-framework/

Investigate:

- Siri Shortcuts
- Action Button integration
- On-device speech synthesis
- Voice selection and previews
- Adjustable narration speed
- Background playback
- Bluetooth controls
- Lock-screen controls
- Resume playback
- Pronunciation overrides
- Guided voice interviews
- Hands-free journal capture
- On-device intelligence

Distinguish Siri command integration from access to Siri's
actual synthesized voices.

Do not promise unsupported Apple functionality.

Voice Mode should eventually allow players to listen to their
personalized recap while a game loads and dictate their session
summary when they finish playing.

---

# 9. OPTIONAL AI PROVIDERS

## Anthropic

https://platform.claude.com/docs/
https://platform.claude.com/docs/en/about-claude/pricing

## OpenAI

https://developers.openai.com/api/docs/
https://developers.openai.com/api/docs/pricing

## Google Gemini

https://ai.google.dev/
https://ai.google.dev/gemini-api/docs/pricing

## OpenRouter

https://openrouter.ai/
https://openrouter.ai/docs/api-reference/authentication

## Local inference

https://ollama.com/
https://lmstudio.ai/
https://github.com/ggml-org/llama.cpp

Evaluate:

- Optional user-funded API access
- On-device inference
- Local desktop inference
- Provider-independent architecture
- Structured voice transcription processing
- Intelligent journal connections
- Progressive hints
- Evidence-based personal recaps
- Conversational journal functionality

Initial preference is to avoid mandatory AI subscriptions.

Never place private developer API credentials inside a
distributed application.

Do not transmit personal journal information without explicit
permission.

All essential functionality must remain available without AI.

---

# 10. DESKTOP AND CLOUD RESEARCH

## Tauri

https://tauri.app/

## Supabase

https://supabase.com/
https://supabase.com/docs

Investigate future:

- Windows application
- macOS application
- Linux and Steam Deck compatibility
- Shared business logic
- Portable local backups
- Optional cloud synchronization
- Cross-device conflict resolution
- Screenshot storage
- Version history
- Optional subscription-based services

Avoid prematurely introducing hosted infrastructure.

---

# 11. STORE REQUIREMENTS AND BRANDING

## Apple

https://developer.apple.com/app-store/review/guidelines/
https://developer.apple.com/app-store/product-page/
https://developer.apple.com/app-store/small-business-program/
https://developer.apple.com/programs/

## Google Play

https://support.google.com/googleplay/android-developer/
https://support.google.com/googleplay/android-developer/answer/14151465

## Trademark research

https://tmsearch.uspto.gov/
https://www.uspto.gov/trademarks/search/likelihood-confusion

Verify current requirements before release.

Investigate Press Pause and PressPause for relevant trademarks,
existing software, gaming products, brand confusion, domains
and App Store availability.

The branding remains provisional until adequately researched.

---

# 12. CURRENT VISUAL DESIGN DIRECTION

Brand:
Press Pause

App Store title:
Press Pause – Game Journal

Subtitle:
Video Game Tracker & Backlog

Visual identity:
- Two ribbon bookmarks forming a pause symbol
- Midnight charcoal background
- Lavender primary accent
- Warm ivory typography
- Muted sage completion indicators
- Soft amber unresolved discoveries
- Minimalist modern interface
- Subtle editorial and archival aesthetics
- Large game artwork
- Collapsible sidebar
- Simple and Advanced views
- Customizable dashboard

Suggested colors:

Background: #121016
Primary accent: #B8AFF5
Primary text: #F5EFE6
Completed objectives: #91B9A2
Unresolved discoveries: #D8B477

Use the accompanying Press Pause concept image as visual
direction when supplied.

The interface should feel comfortable during extended use
and remain visually appealing without excessive decoration,
unnecessary animations or intrusive gamification.

---

# 13. COMPETITIVE USABILITY TESTING

Use consistent scenarios when evaluating competitors and our
own implementation.

Scenario A:
Add a game, create a discovery called "Weird door behind
waterfall", save it and return to gameplay.

Scenario B:
Create a character group called "Spider Faces" without knowing
their official name. Add a custom objective to kill golden
spiders. Enter 17 with an unknown maximum. Set a reminder at
20. Later change the maximum to 100.

Scenario C:
Return to a game after a simulated 47-day absence. Determine
the last location, next objective and unresolved discoveries
without encountering spoilers.

Scenario D:
Connect two character portraits with a draggable string,
assign a suspected relationship and attach supporting evidence.

Scenario E:
Import a map, place a discovery marker and open the associated
journal entry from that marker.

Scenario F:
Listen to a personalized recap and record a new discovery
without requiring extensive manual interaction.

Measure:

- Number of taps
- Time required
- Mandatory fields
- Navigation depth
- Backtracking
- Accessibility
- Cognitive load
- Accidental spoiler exposure
- Data duplication
- Offline reliability
- Error recovery

For each competitor review, document:

1. What they do well.
2. What appears unnecessarily complicated.
3. Which interaction patterns we should consider.
4. Which approaches we should avoid.
5. How our implementation could improve the experience.
6. What still needs firsthand verification.

Maintain a living competitor research document throughout
development.

---

# 14. FINAL DEVELOPMENT PHILOSOPHY

The core purpose of Press Pause is to preserve a player's
personal experience of a game.

The application should support someone who simply wants to
remember where they stopped, as well as someone documenting
every character, item, discovery, relationship and theory.

Allow players to use their own descriptions, nicknames and
incomplete information.

Prioritize recording information quickly and organizing it later.

Keep advanced functionality optional and discoverable.

Protect the player's sense of discovery.

Respect the player's time, privacy and ownership of their data.

Use competitor research to improve usability without losing
the application's distinct identity.

Preserve the complete existing product specification and
development checklist. Treat this document as supplementary
research and updated design direction.
