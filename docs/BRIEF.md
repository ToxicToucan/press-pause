# Press Pause – Game Journal

**Claude handoff • Version 2.4 • 22 December 2026**  
**Subtitle** — Video Game Tracker & Backlog  
**Home screen** — Press Pause  
**Tagline** — Pick up where you left off.

**Start here.** Give Claude this file and the kickoff below. This is the full product brief, the development checklist and the handoff between sessions. Use the latest exported copy. The standalone prompt in the package is identical to the kickoff. Review first, then start development when a workspace is available.

**Working identity.** The owner chose the name Press Pause on 22 December 2026, replacing the earlier working title Last Save. A quick web search found no video game journal with this name. No trademark, store or domain check has been done. Keep the display name in configuration, avoid provider-specific permanent identifiers and complete a naming review before public branding. A rename should never require moving journals or breaking existing backups. There are no claims of implemented features or completed app tests.

**What changed since v1.** All 60 original task IDs remain. Eight additions cover spoken recaps, listening controls, voice preferences, extended narration, Siri testing, external recap links, licensed playback and an interactive journal. Version 2.2 adds a basic backup (M1-69) and moves three tasks to after launch. The owner then asked for iPhone Duo support, which is M2-70, a play timer (M1-71), a game banner (M1-72), Library shelves (M1-73) and a choice of game page picture (M1-74). There are now **74 tasks**, including **40 through the first iPhone release**. That counts maps with pins (M3-36), which the owner moved into it on 23 December 2026. The order on the page determines priority. Numbers stay stable so older progress can be reconciled.

> Let me put a game down for six months, open my journal and know what to do next without spoiling the answer. Let me record “Spider Faces” in seconds while the controller is still in my hand.

## 1. Instructions for Claude

Start with the first unfinished, unblocked essential task. Read sections 1–5 before coding, then the relevant milestone and its test cases. Read the entire brief before making architectural decisions. Keep the owner's existing work and repository instructions intact. A small working build with evidence is the goal of the first session.

### Copyable kickoff

```text
Read docs/BRIEF.md in full. Act as my product critic first and my lead engineer second. This is Press Pause – Game Journal, an iPhone-first personal journal and optional backlog tracker. I develop on Windows and can test on an iPhone. Keep the app independently useful and easy to rename.

First give me your candid assessment before making changes. Identify the strongest reason someone would keep using this, the biggest reason they might quit, what you would cut or reorder, and the three highest-risk assumptions with inexpensive ways to test them. Challenge the roadmap and architecture. In particular, evaluate whether voice playback and Siri justify native Swift or fit a React Native and Expo approach with native modules. Separate facts, recommendations and unresolved questions.

If you have repository access, inspect its instructions, working tree and existing progress before editing. After presenting the assessment, proceed with the smallest working M0 slice in the same session unless I explicitly requested review only or a material decision blocks that slice. Start with the first unblocked unfinished task. Demonstrate adding a game offline, recording a discovery and stopping point, reopening and seeing a useful Recap recap. Keep the text recap usable before adding any narration. Do not build the full roadmap at once.

Preserve my existing work. Keep the latest brief in version control. Create or update a concise CLAUDE.md without overwriting existing instructions. Point it at the brief, real run and test commands, architecture decisions and current milestone. Update the brief by stable task ID and evidence line. Report changed paths, tests actually run, checks still pending and the next concrete task. Never mark unverified work complete.

If you only have chat access, provide the critique and a copyable first-session prompt for Claude Code. Do not claim to have edited files or tested an app. Do not spend money, register a name, contact providers, publish or transmit personal journal data without my explicit authorization.
```

### First build demonstration

1. Start offline on a fresh install. Add a custom copy of Ocarina of Time. Leave the artwork blank.
2. Save “Locked door behind the waterfall” from the game screen without choosing a type, location or official name. Add “Try the upper path” as an objective.
3. Write “Stopped near the falls” in **Where I Left Off**. Close and relaunch the app.
4. Tap **Recap** and see the saved note, unfinished objective and unresolved discovery. Follow the link back, mark it resolved, undo, then confirm the change persists.
5. Open a different game. Nothing from the first journal appears there. Demonstrate that a person can also add titles to the backlog and never open a journal.

### Ranking and release contract

The ordering is a proposed delivery plan. High product value and implementation order can differ. Character objectives, Discoveries and resuming play are essential. Maps with pins are part of the first release. The board and drawing maps are flagship follow-ups. Commercial and permission-dependent work stays separate from basic usefulness.

| Order | Priority | Milestone | Exit condition |
|---|---|---|---|
| 1 | P0 | M0 • First usable build | Demonstrate the five steps above with persistent local data. |
| 2 | P0 | M1 • Essential feature set | Complete the character, progress, backlog and recovery tests. |
| 3 | P1 | M2 • First public iPhone release | Ship local Listen, voice capture and the release checks. Siri and external services can follow. |
| 4 | P2 | M3 • Deeper journal | Ship independently useful tools in rank order. Validate the board before polishing themes. |
| 5 | P3 | M4 • Optional connections | Enable providers one at a time after integration checks. No provider blocks the offline app. |
| 6 | P4 | M5 • Expansion | Validate demand, platform access and economics before each investment. |

**P0** makes a useful private beta. **P0 + P1**, without the three tasks listed under After launch in M2 and with M3-36, is the public launch scope. If a third-party service is unavailable, retain the documented fallback, separate the integration into its own later task, and record the owner's scope decision. Never check off unavailable functionality. The public build requires the narrated personal recap. Test Siri invocation feasibility early, then ship the supported commands in M3. Prototype high-risk interactions early with disposable fixtures when useful.

### One progress record

The task list below is the source of truth. The companion offline tracker can load this Markdown, edit task states and notes, then download an updated Markdown file. Keep the latest version in the repo and load it before each tracker session. The embedded starter copy never polls your repo. Compare changes before replacing work from another session.

| Mark | Meaning | Required evidence |
|---|---|---|
| [ ] | Ready or planned | Dependencies appear on each task. |
| [~] | In progress | Branch or changed files and next action. |
| [?] | Ready for review | Tests run and specific remaining check. |
| [!] | Blocked | What failed, who or what can unblock it, independent work to pursue. |
| [x] | Verified | Test or reproduction result plus a file, commit or build reference. |

When migrating an older brief, match by ID. Carry evidence forward only after reviewing changed requirements. M0-09, M2-31, M2-33 and M3-43 now have additional checks. Reopen those if prior evidence is insufficient. Do not import an old roadmap over the new one.

Keep the ID, title and one indented **Evidence** line per task intact. Use a single line for the latest evidence. Keep longer test logs in the repo. Count only verified tasks, report each milestone separately, and report any blocked launch task by ID. Task counts measure scope coverage, not hours or readiness by themselves. Reopen a task if a regression breaks its acceptance test. For added scope append a stable new ID, never recycle one. Review changed dependencies before marking a milestone shipped.

**Suggested evidence format** — date · environment/build · test and observed outcome · next check or blocker. Example only — “2026-12-22 · simulator build 12 · 3 counter tests pass · physical VoiceOver test pending” belongs in review.

## 2. Product and audience

Three people should feel immediately at home.

- A backlog collector adds games, prioritizes purchases, sees completion percentages and picks a game for tonight.
- A returning player records the next action quickly and wants a reliable refresher after a long break.
- An investigator connects people, locations, items, theories and screenshots while preserving their own interpretation. The same person may use all three styles across different titles.

**Product rules**

1. A nickname is valid data. An entry can begin as “weird door” or “Spider Faces.” Never require canonical naming, an account, a network lookup, an AI key or a completed form to save a thought.
2. Save first. Optional details, transcription cleanup and suggested links can follow. Keep original words, player corrections and the distinction between observed facts and guesses.
3. Every structured feature has a lightweight path. Default to Simple. Advanced reveals sections of the same data. A player can ignore the journal entirely.
4. Track the same fact once. A character task visible in four places still has one ID and one count. Source links open the exact record. Navigation back preserves scroll, search, filters and unsaved work.
5. A player's knowledge is scoped to a playthrough. A replay should not reveal old solutions, hidden portraits or achievement descriptions by default.
6. Respect ownership of notes. Work offline, export and restore without a subscription. On cancellation retain access to local records. Keep network use optional and visible.
7. The app records progress. It does not change game saves, unlock official achievements, read emulator memory or infer completion from time played.

### Proposed design targets to test

- When the owner uses the first build, aim to add the first game within 30 seconds. Time from first launch with the game title ready.
- From a game, aim for two taps plus typing to save a discovery. Allow direct **+ Discovery** and **Save**. Keep the keyboard open for “Save and add another.”
- A pinned count changes in one tap. A recap takes one tap from the dashboard. All gesture actions have visible alternatives.
- After a real break from a game, the owner should be able to identify the last location, the next action and one unresolved lead using only the recap. Record what the recap misses before adding more controls.

## 3. Screen and interaction plan

| Surface | Default content | Optional depth |
|---|---|---|
| Home | Continue playing, Recap, Listen, pinned counters, Up Next | Library-first or journal-first layout, recent activity, widgets |
| Library | Covers or list, search, status filters, game progress | Custom collections, smart filters, purchase details, multiple copies |
| Game overview | Title, platform, cover, play status, personal rating, completion | Run switcher, milestone pins, collapsed side sections |
| Current journal | Where I Left Off, objectives, discoveries, notes, End Session | Full session timeline, related entries, screenshots, voice interview |
| Voice Mode | Listen, pause, resume, transcript, voice preview | Recap type, speed, chapters, pronunciation, shortcut and explicit external handoff |
| Quick Capture | Text, microphone when available, current game, save | Entry type, location, tags, dictation, attach, save another |
| Discoveries | Open first, filter by location, resolve, reopen | Requirements, evidence, theories, map pins, related people |
| Person or group | Display name, portrait, objectives, notes | Encounters, aliases, relationships, external sources, memberships |
| Resources | Preferred wiki, bookmarks, videos | Source settings by region, language, guide timestamps |
| Settings | View, export, restore, permissions, privacy | Provider controls, cloud, theme, shortcuts, per-game defaults |

**Navigation.** Proposed phone tabs are Home, Library, Capture, Discoveries and More. The game header opens a drawer with Overview, Objectives, Discoveries, Journal, Characters, Connections, Items, Locations, Maps, Lore, Achievements, Resources, Reviews and Statistics as they become available. Hide unfinished destinations. On larger screens use a collapsible sidebar. No duplicate databases for different views.

**Appearance.** The look is slightly retro and programmer-like. There is one layout, called Desktop: windows with title bars, 2 point borders, square corners, solid offset shadows, Departure Mono for headings and controls, and Fusion Pixel for notes and lists. A setting swaps Fusion Pixel for IBM Plex Mono, which is easier to read. A theme changes the colors, and can change how edges are drawn: raised buttons in most, bevels in one, heavy lines in another. Nineteen themes ship: Beige, Brown, Midnight, Cereal Lane, Poster, One Dark Pro, nine popular editor themes and four old computer looks with names of our own. By default the app is Beige in light mode and Midnight in dark mode. [THEMES.md](design/THEMES.md) has the sizes, licenses and rules, and [themes.json](design/themes.json) has every color. Avoid large rounded buttons and smooth gradient art. The symbol is a pause sign made of two pixel-edged ribbon bookmarks. Preserve the art aspect ratio. Give missing covers a dithered pixel scene with the title underneath. Include numerals with progress bars and text labels with status colors. Support larger text and reduced motion. Offer list view for dense libraries. Later consider OLED black, cover-derived accents and themed boards, subject to contrast checks. Keep names, illustrations and sample assets original or authorized.

**Onboarding.** Open directly to “Add a game” with optional sample and Skip. Explain Simple and Advanced in a small selector that can be ignored. Never require the user to choose a persona, enter a key, import a library, enable notifications or sign up. Offer contextual tips once, allow permanent dismissal, and request each permission at the action that needs it. An empty game has a single clear next action.

## 4. Behavioral contracts

### Library, ownership and play status

Store a game identity separately from editions, access, intent, progress and collection membership. One player might have beaten a borrowed copy and still want to buy a physical edition. Another may own a remake and an original with the same title. Avoid collapsing distinct games solely by name.

| Dimension | Suggested values and rules |
|---|---|
| Play state | Haven’t Started, Started, Currently Playing, On Hold, Beaten, Dropped, Replaying. Started can mean previously tried. Currently Playing is an active rotation. |
| Intent | Independent Want to Play and Want to Buy flags. Do not clear one automatically when toggling the other. |
| Ownership and access | Unknown, owned, borrowed, subscription, formerly owned. Track platform, edition, store, region, language and physical/digital separately. Emulation is a play method. |
| Collections | Favorites and Archive are independent flags. Custom categories are many-to-many. Hide or rename built-in display labels while retaining stable internal values. |
| Completion | Beaten is an explicit story milestone. 100% Completed uses a confirmed overall value or explicit completion, never the count of known tasks alone. Keep prior completion history during replays. |
| Queue | Up Next supports drag ordering and accessible move buttons. Priority and queue position are different. |

Do not silently change ownership when adding a journal. Offer a reversible status change after first session. Use distinct game counts for library totals and label any per-edition counts. Overlapping filters need not add to the total. Default sorting is stable across relaunches. Search original names, user names, aliases, platform and tags, including Japanese text, apostrophes and diacritics.

### Discoveries, locations and people

A discovery is something noticed. An objective is something to do. “Door under the waterfall” can link to “Find a key.” Resolving either asks whether to update the other. Never silently complete unrelated objectives. Show unresolved discoveries associated with the current area, including those with no requirement yet. Allow manual location selection without GPS.

- Types include obstacle, locked door, key item, puzzle, symbol, unexplored path, treasure, merchant, character, boss, enemy, document, mechanic, mystery, secret, code, item, power and custom. Codes, Items, Mysteries, Powers and Puzzles each have a tab on the game's page, and Misc has the unsorted ones.
- Statuses include Unresolved, Investigating, Missing requirement, Ready to revisit, Resolved, Set aside, Inaccessible and Ignored. The first release can show Open and Resolved plus an optional return flag. Permit direct transitions and reopening. Preserve history.
- Model regions, floors and rooms as optional parent links. Prevent cycles. Distinguish identically named rooms by parent path. Moving a room preserves all references. Merge duplicate locations with a preview.
- A person can begin as an unknown knight with a photo. Adding the official name leaves the nickname searchable and optionally primary. A suggested merge shows affected notes, portraits, tasks, locations and edges before approval. Keep conflicting facts as alternatives. Support groups with their own objectives and portraits.
- A character record can have unlimited handwritten objectives. “Visit again,” “Collect ten,” “Deliver a bottle,” “Investigate the story” and “Ask after getting the key” all use the same underlying task model.

### Counters and overall completion

- Use explicit kinds for checkbox, unlimited integer counter, bounded counter and checklist. A missing target is unknown. Never use zero to represent unknown. Allow zero current, forbid negative counts and nonpositive targets. Reject invalid text with an inline explanation. Use integer counts and decimal percentages.
- Tap the value to type an exact amount, tap the target to edit or remove it, and use plus/minus for the configured positive step. Do not rely on dragging a slider. A downward step stops at zero. Undo restores count, target, completion and the corresponding milestone state together.
- If the user lowers a target below the current count, explain the mismatch and offer to keep the actual count or cancel. Show 22/20 when retained, fill at most 100%, preserve 22. Never discard progress silently.
- Auto-complete is optional. When enabled, reaching or exceeding the target completes the task. Dropping below it reopens that auto-completed task. For manually managed tasks, ask before overriding a deliberate completion. A reminder at 20 fires on 17 → 21 exactly once. A correction and re-crossing does not repeat it unless reset. If multiple thresholds are crossed, group the reminders.
- Checklist completion uses selected completed direct children divided by selected direct children. No children means unknown. Prevent cycles. Avoid counting the same child again as a separate top-level contribution.
- **Manual overall** allows 0.0–100.0 inclusive. Support exact input and optional slider. Preserve the previous manual value when switching to a computed method. Store story, overall, achievements and known objectives independently.
- **Known progress** averages the normalized fractions of selected distinct top-level tracked goals. Checkbox is 0 or 1, bounded progress is min(current/target, 1). Unbounded counters have no fraction. List exclusions. Show “No measurable goals” for an empty denominator. Never infer story or overall completion from discovered goals.
- **Weighted mode** divides the sum of category fraction × weight by the sum of selected weights. Require nonnegative weights totaling 100 before committing. If a positive-weight category has no measurable data, keep the estimate unavailable until the player explicitly adjusts weights or supplies data. Count each goal once using a chosen primary category. Show coverage and a preview. Round for display only. Do not badge a rounded 99.96% as complete.
- Example — 75% story at 60% weight plus 25% collectibles at 40% gives 55% overall. Adding a link to the same collectible objective on a second character leaves 55% intact. Imported achievement progress stays distinct unless explicitly selected.
- Unknown totals, hidden totals and genuinely empty progress are different. Omit sensitive denominators, ratios, bar lengths and screen reader hints when the player elects to hide them.

### Session memory and spoiler boundaries

**Where I Left Off** is editable player input. **Recap** is a read-only view of that input and linked records. **End Session** archives a dated snapshot. Avoid creating an extra session for every keystroke. Keep partial drafts across interruptions. When no session exists, show the most recent saved notes and invite the player to write their first stopping point.

The default recap uses the active run's latest visible stopping point, location, explicit next action, pinned incomplete tasks, and recent open discoveries in that location. Give each sentence a visible source and stable section ID for later narration. Show up to three of each with “See all.” Fall back to recent open leads elsewhere, clearly labeled. Link every line. Never invent dates, locations or next actions. If notes conflict, show dates and let the player decide. Mark player theories and machine guesses separately.

**Visibility policy.** Treat every imported field, image and relationship as a separate disclosure. Hidden material stays outside all ordinary queries and model inputs. Never preload a full biography into a visible component and hide it with styling. A spoiler can be a name, a portrait, a source URL, a trophy badge, a map, a count or the existence of a relationship.

| Mode | What may be shown |
|---|---|
| Strict, default | Current-run player notes and explicitly accepted visible fields. Use deterministic retrieval for strict recaps and hints. |
| Assisted | Propose matches or hints from selected authorized sources after opt-in. Label inference and provide supporting records. Machine filtering can fail. |
| Unrestricted | Player can request full sources and solutions. External browsing leaves journal protections. Retain per-field locks until explicitly changed. |

Reveal once, remember for this run, and hide again should be separate choices. Use neutral placeholders. Protect thumbnails, titles, notifications, autocomplete, widgets, accessibility labels, analytics, clipboard previews, exports, recaps, read-aloud, future run history and AI context. Hide a guide's revealing title behind an editable neutral label. Full private backups may contain hidden content with a clear warning. Shared exports default to visible content only.

### At a glance

| Phase | Tasks | What to demonstrate |
|---|---:|---|
| M0 | 10 | Add, quit, reopen, remember. No network. |
| M1 | 20 | Complete the Spider Faces workflow and restore a backup. |
| M2 | 9, plus 3 after launch and M3-36 | Listen with the phone locked, dictate an update, hear the correction. |
| M3 | 12 | Link portraits, pin discoveries on maps and launch a recap hands-free. |
| M4 | 12 | Connect authorized services one at a time without exposing private notes. |
| M5 | 8 | Validate demand for more platforms, cloud and paid services. |

## 5. Ranked implementation checklist

Within a milestone the first row has highest priority. “Needs” names direct prerequisites. M0–M2 are cumulative release gates, except for the tasks listed under After launch. Later tasks can ship independently when their prerequisites and relevant release checks pass. Each “Verify” statement is a minimum observable acceptance test in addition to the shared contracts above.

### M0 · P0 · First usable build

- [?] **M0-01 · Repository and runnable shell**
  - **Needs** — None
  - **Build** — Inspect existing code, choose compatible tools, add repeatable setup, type checks and a small automated test. Establish local navigation and error handling.
  - **Verify** — A fresh checkout starts using documented commands. Record which platforms actually ran.
  - **Evidence** — 2026-12-22 · Expo SDK 58, PR 1 · type check, lint and tests pass, a clean clone installs and starts · the sideloaded builds 2 and 6 run on the owner’s iPhone Duo, seen in their screenshots · the Windows launcher and Expo Go on the phone have not been run

- [x] **M0-02 · Durable local storage**
  - **Needs** — M0-01
  - **Build** — Introduce stable IDs, schema migrations, transactions, foreign keys and separate game, edition and playthrough ownership. Create a run lazily on first journal action.
  - **Verify** — Persist two games, restart offline, migrate a seeded earlier database twice safely and exercise a failed write without losing prior data.
  - **Evidence** — 2026-12-22 · tests/storage.test.ts · games survive a restart, a version 1 journal upgrades and reopens safely, a failed write rolls back, and a playthrough starts only on first journal use · on the owner’s iPhone Duo, four games survived installing build 6 over build 2 · 2026-12-23, the owner’s iPhone Duo: they tried “Save discoveries, objectives and notes with no internet” and said it works, without naming the build or each step

- [x] **M0-03 · Manual game library**
  - **Needs** — M0-02
  - **Build** — Add, edit, archive and reopen a game with only a title. Optional platform, release year, region, display title and local cover fallback. Warn on likely duplicates.
  - **Verify** — Two titles with the same name and different editions remain selectable. No remote service is contacted.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 4, tests/library.test.ts · add, edit, archive and reopen, optional details, genre pictures, a duplicate warning that still lets you save, and two games with the same title stay separate · also delete with undo and a Deleted games page · no network call in the app test · 2026-12-23, the owner’s iPhone Duo: they tried “Add games and sort your backlog” and said it works, without naming the build or each step

- [x] **M0-04 · Backlog essentials**
  - **Needs** — M0-03
  - **Build** — Expose Started, Haven’t Started, Currently Playing, On Hold, Dropped, Beaten, Want to Buy, Want to Play and Favorites. Show counts and filter by status.
  - **Verify** — A beaten borrowed game remains on Want to Buy. A backlog-only player never has to create a journal.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/library.test.ts · six play states, Favorite, Want to play and Want to buy are separate, so a beaten borrowed game stays on Want to buy · filters show counts · nothing asks for a journal entry · seen in Chromium · a List button shows the Library without covers, and the choice is kept · hold a game or tap its ... for favorite, archive and delete · 2026-12-23, the owner’s iPhone Duo: they tried “Add games and sort your backlog” and said it works, without naming the build or each step

- [?] **M0-05 · Simple dashboard and navigation**
  - **Needs** — M0-03
  - **Build** — Build Home, Library, quick capture, game overview and a collapsible drawer. Route actions to the selected game. Give blank states an action.
  - **Verify** — Switch games and return via Back. No entry leaks to the previous game. Empty sections stay unobtrusive.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · Home, Library, game page and quick writing · swipe between tabs and back · Places and Characters open from the game page and stay as small rows, instead of a separate drawer · tests show entries never leak between games · not checked on the iPhone yet

- [x] **M0-06 · Quick discovery capture**
  - **Needs** — M0-05
  - **Build** — Save a single line from the game. Add optional location text, notes, type and return flag. Include edit, resolve, reopen and undo.
  - **Verify** — Save “Weird door near waterfall” in two taps plus typing. Resolve, undo, force close and verify the original wording survives.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 5, tests/entries.test.ts and tests/app.test.tsx · “Weird door near waterfall” saves in two taps plus typing, with optional place, notes, type and return flag · resolve, undo, edit and delete work, and the first wording survives a restart · 2026-12-23, the owner’s iPhone Duo: they tried “Save discoveries, objectives and notes with no internet” and said it works, without naming the build or each step

- [x] **M0-07 · Objectives and notes**
  - **Needs** — M0-05
  - **Build** — Write a standalone note or checkbox objective with inline completion, edit, pin and undo. Turn a discovery into a linked task without losing the original.
  - **Verify** — Closing “Find the key” does not silently resolve the door. Reopening works after restart.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/entries.test.ts · notes and to-dos with inline completion, edit, pin and undo · finishing “Find the key” leaves the door open and says so · a note was typed and saved with real taps in the iPhone Duo simulator (run 51172220906) · build 10 sent to the owner · 2026-12-23, the owner’s iPhone Duo: they tried “Save discoveries, objectives and notes with no internet” and said it works, without naming the build or each step

- [x] **M0-08 · Where I Left Off and End Session**
  - **Needs** — M0-06, M0-07
  - **Build** — Save location, actions, accomplishments, next step and freeform text. Handle drafts, date, optional duration and history. Suppress duplicate submissions.
  - **Verify** — Two sessions remain distinct. Interrupt a third and recover the draft. Double tapping Save produces one snapshot.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 6, tests/sessions.test.ts · place, next step, what you were doing, what you got done, notes, day and play time · two sessions stay distinct, a double tap saves one, and a draft survives closing the app, checked by reloading in Chromium · 2026-12-23, the owner’s iPhone Duo: they tried “Write where you left off when you stop playing” and said it works, without naming the build or each step

- [x] **M0-09 · Local recap**
  - **Needs** — M0-08
  - **Build** — Use the deterministic rules in section 4. Produce ordered, cited statements from visible records that can later be narrated. Link to current records and show their dates. Offer a first-session fallback.
  - **Verify** — Run the five-step first-build demo in airplane mode. Completed tasks disappear from open work while historical notes remain.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · src/domain/recap.ts, tests/sessions.test.ts · the first build demo passes as a test: stopping point, open to-do and unresolved discovery show, finished ones leave, reopening brings them back · each line opens its record · seen in Chromium · 2026-12-23, the owner’s iPhone Duo: they tried “Open Recap and know what to do next” and said it works, without naming the build or each step

- [?] **M0-10 · First build regression gate**
  - **Needs** — M0-04, M0-09
  - **Build** — Add repeatable integration coverage of the complete journey. Include a tiny optional synthetic fixture, kept separate from real data.
  - **Verify** — Record restart and cross-game isolation results. Remove the sample set without touching a user-created game.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/journey.test.tsx goes through the real screens: add a game, a discovery with a place and a person, a counted goal, a stopping point, restart, recap · a second game stays empty throughout · More has an optional sample game, and removing it leaves the player’s own game and note alone · not checked on the iPhone yet

### M1 · P0 · Essential feature set

- [~] **M1-69 · Basic backup and restore**
  - **Needs** — M0-10
  - **Build** — Export everything M0 stores to one versioned file the player can save outside the app, then restore it. Validate the file before changing anything. Keep the format readable by the full backup in M1-24.
  - **Verify** — Export real M0 data, restore into an empty install and compare games, discoveries, objectives, notes and sessions. A damaged or newer-version file leaves the current journal unchanged.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/backup.test.ts · games, notes, to-dos, discoveries, stopping points, theme and deleted items restore into an empty journal and match · damaged, foreign and newer files change nothing · a restore can be undone · file saved and restored in Chromium · next is saving and restoring on an iPhone · places, characters, groups, counters and ratings are in the backup too · 2026-12-23 · tests/copies.test.ts, tests/copies-screen.test.tsx · the app also keeps the last five copies on the phone, and one from an old format restores · 2026-12-26 · a restore that fails or is cut off at any step leaves the older recovery copy as it was, and one that was saved finishes at the next start · made with failures put in by the tests, not on an iPhone

- [x] **M1-11 · Locations and return lists**
  - **Needs** — M0-10
  - **Build** — Promote location text to reusable areas with floors, rooms and backlinks. Allow new locations inline. Filter discoveries and people by area, status and unknown location.
  - **Verify** — Two East Halls under different floors stay distinct. Renaming one updates links and preserves notes. Reject circular parents.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 7, tests/world.test.ts · typing “Castle > East Hall” makes both places · two East Halls on different floors stay apart, a new name shows everywhere, circles are refused · old typed places become real ones on upgrade · a Places page with open counts, things to go back for and discoveries without a place · 2026-12-23, the owner’s iPhone Duo: they tried “Characters, groups, nicknames and locations” and said it works, without naming the build or each step

- [x] **M1-12 · Characters, aliases and groups**
  - **Needs** — M1-11
  - **Build** — Create people, families, factions or unknown groups under a nickname. Add a primary name, aliases, description, affiliation, status, first and last encounters, memberships and arbitrary notes.
  - **Verify** — Find “Spider Faces” by nickname and official name after relaunch. Adding a member keeps group history intact.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 7, tests/world.test.ts and tests/journey.test.tsx · people and groups with other names, description, side, status, first met, last seen, place and notes · “Spider Faces” is found by nickname and real name after a restart · people who left a group stay in its history · 2026-12-23, the owner’s iPhone Duo: they tried “Characters, groups, nicknames and locations” and said it works, without naming the build or each step

- [x] **M1-13 · Shared character objectives**
  - **Needs** — M1-12
  - **Build** — Attach any number of user-written goals to a person or group. Support multiple linked people, places and discoveries. Show the same record in the master list and recap.
  - **Verify** — Mark a goal complete on one character. All views update once. Unlinking a person leaves the underlying goal intact.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · one goal can belong to any number of people and shows once per list, on their page, the game page and the recap · unlinking or deleting a person keeps the goal · schema 9, tests/goals.test.ts · a goal can also be about several places and discoveries, shows on each of their pages, and keeps those links while one of them is deleted · 2026-12-23, the owner’s iPhone Duo: they tried “Characters, groups, nicknames and locations” and said it works, without naming the build or each step

- [x] **M1-14 · Editable counters and progress bars**
  - **Needs** — M1-13
  - **Build** — Implement exact entry, plus/minus, changeable target, optional label, unlimited mode, progress text, adjustable step, undo and auto-complete per section 4.
  - **Verify** — Change 17/? to 17/100, then 34/100, 34/50 and back to unknown. Confirm 34 survives. Test invalid, zero and over-target inputs.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/world.test.ts · 17/? to 17/100, 34/100, 34/50 and back to unknown keeps 34 · invalid, zero and past-the-total input · plus and minus, step, what is counted, finishing at the total, and undo · 2026-12-23, the owner’s iPhone Duo: they tried “Counters, progress bars, checklists and reminders” and said it works, without naming the build or each step

- [x] **M1-15 · Milestones, checklists and pins**
  - **Needs** — M1-14
  - **Build** — Add user-set thresholds, optional follow-up objectives, checklist rollup and inline updates from the dashboard. Keep reminders local in the journal by default.
  - **Verify** — Cross 20 from 17 in one edit. Show one “Return to Spider Faces” reminder. Complete two of three children and see 67% with a readable count.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/goals.test.ts, tests/journey.test.tsx · 17 to 21 in one edit adds one “Return to Spider Faces”, a correction and a second crossing add nothing, and undo takes the count, the reminder and the to-do back together · two of three steps shows “2 of 3, 67%” · checklists are one level deep, so they can’t loop · pinned entries of every game can be counted and ticked on Home · 2026-12-23, the owner’s iPhone Duo: they tried “Counters, progress bars, checklists and reminders” and said it works, without naming the build or each step

- [?] **M1-16 · Manual game percentages**
  - **Needs** — M1-14
  - **Build** — Add independent story and overall values, decimal entry, editable bar, hide-progress preference, 100% filter and library sort. Preserve unknown separately from zero.
  - **Verify** — A 47.3% game restarts at 47.3%. A beaten title can be 68% overall. Hidden values do not leak through accessible labels.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/collections.test.ts, tests/journey.test.tsx · story and overall percent are separate and take one decimal, so 47.3% is kept · bars, a 100% filter and sorting by percent · hidden progress stays out of the bars, labels, filter and sorting · not checked on the iPhone yet

- [x] **M1-17 · Full backlog and collections**
  - **Needs** — M0-04, M0-10
  - **Build** — Add customizable categories, reorderable Up Next, priority, multi-platform copies, physical/digital format, access details, purchase intent, replay and archive filters. Allow batch categorization with undo.
  - **Verify** — Add one game to three collections, remove a category and confirm the game still exists. Reorder with buttons and persist.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/collections.test.ts · a game in three collections stays in the library when one is deleted · picking many games at once with undo · Up next moves with buttons and keeps its order after a restart · priority, replay, several copies, physical or digital and where a copy is · seen in Chromium at iPhone Duo sizes · 2026-12-23, the owner’s iPhone Duo: they tried “Search, star ratings, collections and wiki links” and said it works, without naming the build or each step

- [x] **M1-18 · Local art and attachments**
  - **Needs** — M1-12
  - **Build** — Select, crop, replace and remove custom covers, portraits and screenshots. Use local attachment IDs, thumbnails and explicit storage cleanup. Include image descriptions.
  - **Verify** — Crop a screenshot into a group portrait. Deny photo access and confirm a text entry still saves. Missing image shows fallback. Deleting a reference preserves shared originals.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · schema 8, tests/photos.test.ts, tests/play-time.test.ts · covers, banners and portraits from photos, the camera or a pasted picture, with crop · photos with descriptions on characters, places, entries and games · deleting a photo keeps a portrait cut from it, and a deleted photo stays until it is deleted forever · lists use a smaller copy made on the phone, which backups leave out · More, Photos lists pictures by size and clears out the ones picked, with Undo · seen in Chromium with two large photos · 2026-12-23, the owner’s iPhone Duo: they tried “Your own covers, portraits and screenshots” and said it works, without naming the build or each step

- [?] **M1-71 · Play timer**
  - **Needs** — M0-08
  - **Build** — Start and Pause on the game page with this session’s time and the game’s total. It counts with the app closed or the phone locked. Times can be corrected by hand, including hours from before the app. One game runs at a time. A timer left on asks instead of recording the night. Pause offers a stopping note, which can be skipped.
  - **Verify** — Start, close the app, reopen it later and see the right time. Save a stopping note and see the total count once. Leave a timer on past six hours and get asked.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 7, tests/play-time.test.ts · only start and end times are saved, so nothing runs in the background · a restart, breaks, the next day, switching games, deleting, corrections, a clock turned back and a forgotten timer · a stopping note takes over the session’s time, so it never counts twice · seen in Chromium, not on the iPhone yet

- [?] **M1-72 · Game banner**
  - **Needs** — M1-18
  - **Build** — A wide picture across the top of the game page that fades into it, under the clock when the phone is open upright. It matches the cover, or uses its own photo. The player moves and zooms a photo to choose what shows, and the photo itself is never cut.
  - **Verify** — Set a banner photo, move it, and see the same part closed, open and sideways. Change the cover and see the banner follow. Undo both.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/play-time.test.ts · one crop fills every banner shape without showing past the edge, the banner follows the cover until it has its own photo, and photos are in the backup · choosing, dragging and zooming seen in Chromium at iPhone Duo sizes, not on the iPhone yet

- [x] **M1-19 · Search and quick inbox**
  - **Needs** — M1-11, M1-12, M1-17
  - **Build** — Search locally by nickname, text, title, alternate title, tags and location. Support an unfiled capture inbox and explicit move into a game. Keep source text.
  - **Verify** — Search accented and Japanese fixtures. Assign an inbox thought once. A note from another run is absent in game-scoped search.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/search.test.ts · finds titles, nicknames, places, notes, links and collections whatever the accents or letter width, Japanese included · leaves out deleted things and earlier playthroughs · an inbox thought moves into a game once, word for word, with undo · 2026-12-23, the owner’s iPhone Duo: they tried “Search, star ratings, collections and wiki links” and said it works, without naming the build or each step

- [?] **M1-73 · Library shelves**
  - **Needs** — M1-17
  - **Build** — Show the Library as shelves named by play state with a line across, and a glow behind each cover in the color of its state. Offer Show and Sort lists. Sorting by title shows one A to Z grid. The glow can be turned off.
  - **Verify** — Change a game’s state and see it move shelf and color. Turn the glow off. Fold and unfold with a list open.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/library.test.ts, tests/theme.test.ts · the owner picked this from mockups · shelves, both lists, the A to Z grid, the plain list and the glow switch seen in Chromium at iPhone Duo sizes, not on the iPhone yet · 2026-12-27, tests/covers-on-home.test.tsx, tests/sliding-text.test.tsx · the list has little covers and status colors, and long titles slide, seen in Chromium and in simulator run 52093129910 on iPhone Duo, not on the iPhone yet

- [?] **M1-74 · Game page picture setting**
  - **Needs** — M1-72
  - **Build** — Let the player pick how a game’s picture shows on its page: Banner, which is the default, Backdrop, which fills the page in the theme’s own colors, or Both. Text stays easy to read on all of them.
  - **Verify** — Try all three with pixel art and with a photo, in a light and a dark theme.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · the owner asked for all three as a setting · all three seen in Chromium at iPhone Duo sizes with pixel art and a photo, not on the iPhone yet

- [x] **M1-20 · Simple, Advanced and sidebar preferences**
  - **Needs** — M0-05, M1-13, M1-17
  - **Build** — Switch global and per-game visibility. Allow hide, reorder and pin. Keep short entry forms with More options and keyboard-safe saving. Include a theme choice covering the themes in docs/design/themes.json.
  - **Verify** — Hide Characters, complete a linked task from Overview, show Characters again and verify the same status. Nothing is destroyed or duplicated.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/sections.test.ts, tests/journey.test.tsx · each part of the game page can be hidden or moved, for every game or one, with Simple and Everything as shortcuts · hiding Characters, finishing their goal and showing them again changes nothing else · checked in a browser at iPhone Duo sizes · the themes and short entry forms came earlier · pinning is for entries, a part is moved to the top instead · Everything is the default until launch, so the owner sees what is new · 2026-12-23, the owner’s iPhone Duo: they tried “Color themes, and the simple or advanced view” and said it works, without naming the build or each step

- [x] **M1-21 · Personal star ratings and reviews**
  - **Needs** — M1-17
  - **Build** — Allow unrated, half stars through five, clear rating, review text, dates and replay interest. Keep the overall score independent of future subratings.
  - **Verify** — Save 4.5 stars, edit the review, clear the stars, filter unrated games and verify the prose survives.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/journey.test.tsx, tests/collections.test.ts · half stars to five, clear, and a review that survives clearing · finish date, want to replay and a “Not rated” list · 2026-12-23, the owner’s iPhone Duo: they tried “Search, star ratings, collections and wiki links” and said it works, without naming the build or each step · 2026-12-27 · schema 26, tests/score.test.ts, tests/rate-screen.test.tsx · a rating can also be typed out of 5, 10 or 100, and fills that share of the stars · older ratings and backups come along unchanged · seen in Chromium, not yet on an iPhone

- [x] **M1-22 · Direct wiki and guide links**
  - **Needs** — M1-12, M1-18
  - **Build** — Set per-game preferred and alternative resources, language, direct URLs and timestamped video references. Attach to a game, character, discovery, place or task. Open in the system browser.
  - **Verify** — Save a Fandom link with a neutral label. Confirm the right page opens and Back retains the entry. Reject unsafe URL schemes, handle offline and never fetch previews silently.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · schema 8, tests/links.test.ts · one main wiki per game, more links, guides and videos with a start time, on a game, character, place or entry · names can be looked up in the wiki · only http and https are accepted, and the app never fetches a page · pages open in a browser over the app, seen in Chromium · 2026-12-23, the owner’s iPhone Duo: they tried “Search, star ratings, collections and wiki links” and said it works, without naming the build or each step

- [?] **M1-23 · Visibility and recovery boundaries**
  - **Needs** — M1-18, M1-19, M1-22
  - **Build** — Implement field-level visibility, sensitive attachment handling, undo or trash, safe link removal and explicit permanent deletion. Separate private backup and visible export policies.
  - **Verify** — Search a unique hidden test string across all shipped views. It never appears before reveal. Restore deleted parent and links or show documented recovery limits.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · schema 9, tests/hidden.test.ts, tests/trash.test.ts, tests/journey.test.tsx · each part of an entry, character, place, stopping point, photo or link can be hidden and given a harmless name · hidden parts are taken out in storage, so no page, search, recap or list of deleted things gets them: a word put in every field was found in none of those until revealed · show once, keep showing for this playthrough, or hide again · Deleted lists everything and restores it, with who or what a photo or link was about · Delete forever removes the rows, drafts, pictures and leftover file pages, and can’t be undone · the private backup holds everything and says so, the readable copy leaves hidden things out · seen in Chromium at the closed Duo size, not on the iPhone yet · limits: the same name written in another note stays visible there, a game’s own title and review can’t be hidden, and older backup files keep what they had

- [?] **M1-24 · Portable backup and restore**
  - **Needs** — M1-69, M1-23, M1-15, M1-16, M1-20, M1-21
  - **Build** — Export a versioned local archive with attachments, manifest and hashes. Validate before importing, preview conflicts, back up the current state and roll back atomically.
  - **Verify** — Restore into a clean install, verify IDs, counts, image bytes, flags, aliases and links. Corrupt the archive and ensure the existing journal is unchanged.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · backup format 2, tests/backup.test.ts, tests/photos.test.ts, tests/hidden.test.ts · one JSON file holds every table, photos included, with a count and a SHA-256 for each · restored into an empty journal with the same IDs, order, links, aliases, flags and photo bytes · one changed letter or photo byte, a missing row, a broken link, a cut-off file or a newer format is refused and the journal stays as it was · before restoring, the page says what comes back, what gets older and what goes, with the names of games that go · the replaced journal is kept on the phone first, and nothing is replaced if that fails · seen in Chromium at the closed Duo size, not on the iPhone yet · 2026-12-26 · tests/backup.test.ts, tests/recovery-screen.test.tsx · a missing table, picture or link is refused before Replace is offered, and backups from every earlier format still open · the page compares what is in both journals, so it names the Notes page, spoilers, playthroughs and drafts, and says it matches only when it does · drafts come back with Undo and never land on another game · left: a cut-off restore, full storage, the file picker and many photos, on the iPhone

- [?] **M1-25 · Private beta gate**
  - **Needs** — M1-24
  - **Build** — Run scenarios A–F below including airplane mode, editing errors and backup recovery. Resolve data loss and cross-run leaks before distributing a build.
  - **Verify** — Record device, build, fixture, observed results and open defects. Unrun device checks remain in review.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · build 27, unsigned · cases A to F pass from start to finish in tests/scenarios.test.tsx, on made-up games, with the app closed and opened again and the network failing · no data loss and nothing from one game in another · open: case C asks for facts and theories to look different, which comes with M2-29 · not run on an iPhone yet: cold start in airplane mode, camera permission, saving and restoring a real file, listed in docs/TESTING.md

### M2 · P1 · First public iPhone release

- [?] **M2-61 · Listen to the recap offline**
  - **Needs** — M1-25
  - **Build** — Add Listen to the dashboard and recap. Use the same visible statements as the text recap. Offer quick, standard, objectives-only and discoveries-only playback with local speech and a transcript. No key, partnership or microphone required.
  - **Verify** — Run case M. On a supported phone with an installed voice, hear the 17-token fixture in airplane mode. Confirm zero network requests, links to sources and no hidden terms. Missing voice falls back to text.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · tests/narration.test.ts, tests/listen.test.tsx · case M with 17 spiders says “3 more until your reminder”, and a hidden total and reminder text are never said · four ways to listen, the words on the page, a tap on a sentence opens its record · pausing, going on, an edit or another choice never leaves two voices · no voice shows the words · speech comes from the phone and the page makes no request · not heard on an iPhone yet, in airplane mode or otherwise

- [?] **M2-62 · Background listening and privacy**
  - **Needs** — M2-61
  - **Build** — Provide pause, resume, stop, section navigation, lock screen and supported headphone controls. Use generic lock metadata. Handle calls, route changes, stale queues and headphone removal.
  - **Verify** — Run case N on a real phone. No automatic speaker spill, doubled speech, leaked titles or resumed stale notes. Document supported controls and device versions.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · tests/lock-screen.test.tsx with a made-up lock screen · keeps reading when the app goes to the background · play, pause, next and previous from the lock screen and headphones · a call or taken off headphones pauses it, and it stays paused · a sentence that was cut off never starts another · the lock screen says Recap and never the game · no real phone or headphones yet

- [x] **M2-63 · Narrator selection and pronunciation**
  - **Needs** — M2-61
  - **Build** — List installed voices, preview a short sample, choose rate and locale and set optional pronunciations for aliases. Keep narration and Siri distinct. Remember preferences on device.
  - **Verify** — Run case O. A pronunciation override changes the audio only. Missing voice or unsupported locale offers an explained fallback. Test text size, VoiceOver and no mic permission.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · tests/voice.test.ts, tests/listen.test.tsx · installed voices by language, four speeds and a made-up sample · “Nyx” said as “Nicks” in the sound while the page and the note keep “Nyx” · a voice that was removed falls back to the phone’s choice and says so · no microphone is used · branch claude/project-thread-nfmzjm · tests/read-aloud.test.ts, tests/voice-download.test.tsx · the first tap on Listen offers Kokoro or Kitten Micro as a download, and the voice page adds, switches and removes them · unknown names and numbers are said, not skipped · a voice that fails hands over to the phone’s · 2026-12-23, iPhone 17 simulator, run 51338163341: both voices read a recap to the end in Listen, and a speech recognizer understood the words · speed there for each second of speech: Kitten Micro 0.33 s, Kokoro 1.31 s · 2026-12-23, the owner’s iPhone Duo: they tried “Change the voice and fix how a name is said” and said it works, without naming the build or each step

- [x] **M2-26 · Voice-first quick capture**
  - **Needs** — M1-25
  - **Build** — Use device dictation or available speech recognition. Keep transcript editable before save. Allow stop, cancel, retry and typing. Use an obvious mic button plus optional hold shortcut.
  - **Verify** — Deny access, go offline, interrupt dictation and correct a misheard name. Confirm no empty entry or unintended audio retention.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-dlvmms · tests/dictation.test.ts, tests/memo.test.tsx with a made-up microphone · every text box has a microphone, except numbers, links and the emoji box · words show while talking, go in at the cursor and can be changed before Save · typed up on the phone only, no recording kept, and it says so when the phone can’t · permission refused, a call, leaving the app and silence keep the words · the voice memo page asks which game, and a shortcut can open it with gamejournal://memo · checked in a browser with a made-up microphone · the simulator build compiles and starts with the speech package · a microphone in the menu of a held game, on the game page and on the session bar listens straight away, and the kind is tapped after talking · closed without a kind, it is a note in the Journal with Undo · 2026-12-23, the owner’s iPhone Duo: they tried “Speak a note instead of typing it” and said it works, without naming the build or each step

- [?] **M2-29 · Richer discoveries and items**
  - **Needs** — M1-25
  - **Build** — Add requirement, detailed status, priority, facts, clues, theories, resolution, notable items and personal references. Let users attach an item to an obstacle.
  - **Verify** — A crescent key and a door can be manually linked. Resolving the puzzle preserves the original theory and does not reveal other items.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-yr6zqk · schema 12, tests/clues.test.ts, tests/hidden.test.ts · a crescent key linked to a door shows on both · solving the door keeps the theory, and a hidden item’s name stays hidden in lists, search and the shared text · four stages, what it needs, facts, clues, theories and how it turned out · “Theory” is said and shown as one in the recap and Listen · priority is Pin to top, and set aside goes last and leaves the recap · walked through in a browser, not on an iPhone yet

- [x] **M2-70 · iPhone Duo and other wide screens**
  - **Needs** — M0-01
  - **Build** — Choose layouts from the space available, never the device model. Read left and right safe areas separately. Keep the open game, scroll position and unsaved text when the phone folds or unfolds. Show Library and the chosen game side by side when open. Build with the iOS 27.1 SDK or later, compare native tabs with the drawn tab bar, and keep the fold clear when half open.
  - **Verify** — Fold and unfold while typing, in both orientations and in Split View. Nothing is lost, hidden behind the status column or split by the fold. Record results from the iPhone Duo simulator or a real one.
  - **Evidence** — 2026-12-22 · layout tests pass · on the owner’s iPhone Duo, build 27 shows the game’s tabs below the clock, and build 6 shows the tabs in the clock strip when closed and open sideways, seen in their screenshots · covers are sized to fit one page · 2026-12-23 · the library shows beside the open game on a wide screen and can be hidden, and folding keeps the game, its tab and the scroll position, by test and in a browser at the Duo’s sizes · 2026-12-23, the owner’s iPhone Duo: they tried “The Duo, closed and open” and said it works, without naming the build or each step

- [~] **M2-31 · Onboarding and accessibility pass**
  - **Needs** — M2-26, M2-29, M2-62, M2-63, M2-70
  - **Build** — Test the first-run experience, dark and high-contrast states, VoiceOver order, text scaling, keyboard, touch alternatives, reduced motion and destructive confirmations.
  - **Verify** — Complete a discovery, counter edit and recovery without relying on color, dragging or speech. Record time and friction for the first-run targets.
  - **Evidence** — 2026-12-23 · Jest and a desktop browser · A first-time tour is built. A script opened every page at iPhone size: every control has a name and is at least 44 points tall or has a larger touch area, no page is wider than the screen, and every hold has a button or VoiceOver action too. Color contrast of every theme is tested · Still open: VoiceOver order, a keyboard and the timed first run on a real iPhone.

- [~] **M2-32 · Privacy, reliability and performance**
  - **Needs** — M2-31
  - **Build** — Audit local permissions, backup exclusions, network calls, storage limits, logs and deletion. Paginate galleries. Test synthetic large libraries, migration from beta and interruption during save.
  - **Verify** — Document representative device measurements, network destinations and failure outcomes. Confirm no keys, private screenshots, transcripts or hidden names appear in diagnostics.
  - **Evidence** — 2026-12-23 · Jest, Node and a desktop browser · With 600 made-up games, reading the library list in Node went from 121 ms to under 30 ms, and long lists and photos load 100 at a time. The app has no log lines, analytics or crash reports. docs/APP-STORE.md lists every place it connects to, and tests cover hidden names, interrupted saves, damaged backups and updates from older journals · 2026-12-27 · Jest and a slowed-down desktop browser · Shelves and boxes open before the save is done, start moving once they are drawn, and covers share one read of each setting. tests/quick.test.tsx · Still open: speed, storage and airplane mode on a real iPhone.

- [~] **M2-33 · iPhone release gate**
  - **Needs** — M2-32
  - **Build** — Run the release checklist below. Prepare original screenshots, store text, reviewer steps and a fallback demo that needs no external credentials. Keep actual submission owner-controlled.
  - **Verify** — Record the naming review, audio cases M–O, a release candidate build, real device results, support and privacy links, known issues, permissions evidence and explicit go/no-go. Submission is a separate decision.
  - **Evidence** — 2026-12-23 · Drafts only, nothing sent · docs/APP-STORE.md has the store text, reviewer steps, privacy answers and a list of what is left. docs/PRIVACY.md and Credits are in the app, and tests keep them right · 2026-12-27, the owner joined the Apple Developer Program, and a workflow to sign and upload is written but has not uploaded yet · Blocked on the owner: accounts and agreements in docs/APP-STORE.md, IGDB’s answer, the name, and real-iPhone results. Screenshots wait for the finished build.

#### After launch

The owner moved these three tasks out of the first public release on 22 December 2026. They keep their M2 numbers. They do not block M2-33 and do not count toward the launch total.

- [ ] **M2-27 · Guided voice interview**
  - **Needs** — M2-26
  - **Build** — Add one-button guided prompts for discovery, character objective and End Session. Support skip, same location, correct, back, read back, add another, save and cancel. Let players disable prompts.
  - **Verify** — Use the voice script in section 7 and confirm several proposed records in one transaction. If parsing is uncertain, retain the raw text for review.
  - **Evidence** — Pending

- [~] **M2-28 · Catalog search and cover lookup**
  - **Needs** — M1-25
  - **Build** — Offer a provider adapter for authorized metadata, search by platform, region, title and year, manual override and custom games. Preserve fan translations, mods and ROM hacks.
  - **Verify** — Test similar regional titles, missing cover, no match, timeout and rate limit. A refresh never replaces custom art. Record authorization and attribution before enabling a real provider.
  - **Evidence** — 2026-12-22 · branch claude/project-thread-yr6zqk · tests/lookup.test.ts · the owner’s lookup server is live and the app is connected to it · a real search in a browser filled in the title, platforms, year and wiki · no match and failure messages, and nothing the player wrote is replaced · a cover that can’t load leaves the pixel art · left: covers on the iPhone, and IGDB’s commercial partnership before anyone but the owner uses it · 2026-12-26 · a title from another region shows under each result, and “Kings Field 2” finds the Japanese King’s Field II · server/test/igdb.test.ts, server/test/lookup.test.ts · checked against the real IGDB with 20 searches, King’s Field II, Lylat Wars and Biohazard 2 among them

- [?] **M2-30 · Basic custom achievements**
  - **Needs** — M1-15, M1-25
  - **Build** — Allow title, icon, notes, manual earn date, playthrough and linked counter or task. Keep private goals separate from official unlocks.
  - **Verify** — Earn, undo and re-earn a manual achievement. It affects only the chosen playthrough and never reports an external unlock.
  - **Evidence** — 2026-12-23 · built early, the launch doesn’t depend on it · branch claude/project-thread-majonz · schema 16, tests/achievements.test.ts, tests/achievements-screen.test.tsx · name, pixel icon, notes, a day and one linked to-do or counter · earn, undo and earn again · each playthrough has its own list · a finished to-do makes one ready and never earns it · backup, Deleted, search, hidden parts and the readable copy · nothing is read from or sent to a store or console · seen in a browser in two themes, on normal, closed Duo and open Duo sizes · left: a try on an iPhone

### M3 · P2 · Deeper journal

- [?] **M3-34 · Multiple playthroughs**
  - **Needs** — M1-25
  - **Build** — Add first run, replay, NG+, mod and challenge labels. Allow opt-in reuse of safe setup, never another run’s solutions by default.
  - **Verify** — Start a blind replay with no prior hints, portrait spoilers or counters. Switching back restores the original run.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-uteo3j · tests/playthroughs.test.ts, tests/playthroughs-screen.test.tsx · first, replay, New Game+, modded and challenge, each with a name if wanted · a new one starts with no entries, characters, places, maps, achievements, photos, links, progress, review or half-written pages, and search, Deleted and Photos name nothing from another one · switching back gives the first one exactly as it was · links for the whole game come along only when asked, as copies · an open session has to end first · play time adds up over all of them · undo, Deleted and backups · a journal from build 40, and a full one written by build 30's own code, upgrade with every earlier value unchanged, and a build 30 backup restores to the same journal (tests/build-30.test.ts) · seen in a browser at phone size and wide · left: an iPhone, with a real journal

- [?] **M3-35 · Drag-string relationship board**
  - **Needs** — M1-12, M1-23, M3-34
  - **Build** — Add a character-first canvas with movable portraits, labeled editable strings, direction, style, evidence and persistent positions. Include an accessible list editor.
  - **Verify** — Run the board scenario. Verify pan, zoom, move, link, edit, delete, undo, relaunch and keyboard alternatives.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-2qz91e · schema 19, tests/connections.test.ts, tests/board-screen.test.tsx · cards drag, strings are drawn from the square under a card or by tapping, and everything can also be done with buttons and in a list · each string has a kind, own words, how sure the player is, an arrow, a color, proof, notes and “not true anymore” · cards, strings and the view are there again after reopening · undo and redo on the board · a character’s page lists their connections · hidden characters, connections and labels show no name, end or word on the board, in lists or in search · backup, Deleted, search and playthroughs · seen in a browser in three themes, on normal, closed Duo and open Duo sizes, with a mouse · left: fingers, pinching, VoiceOver and folding on an iPhone

- [?] **M3-36 · Uploaded maps with pins**
  - **Needs** — M1-11, M1-18
  - **Build** — Import a photo, screenshot or authorized map. Add normalized pins linked to records. Jump in both directions, zoom and switch floors.
  - **Verify** — A pin stays on the same doorway after rotation, zoom and reopen. A linked discovery can be resolved from either view.
  - **Evidence** — 2026-12-23 · part of the first release, the number stays · branch claude/project-thread-2qz91e · schema 15, tests/maps.test.ts, tests/maps-screen.test.tsx · a photo or screenshot as a map, several maps for floors, pins for places, characters and everything written down · a pin opens its record and can resolve it, and the record’s page shows its spot · pins keep their spot through zoom, a new size and reopening · a pin can be placed and moved without dragging · backup, undo, search and hidden parts · seen in a browser in three themes, on normal, closed Duo and open Duo sizes · on the iPhone Duo simulator a pin landed and stayed on the held spot, and a second one was placed with + Pin (run 51325541144) · 2026-12-24 · Search web on the map page opens an image search for the game and the place, and the player copies a picture and pastes it · places from the journal can be tapped, never a hidden one · seen in a browser, copying from Google and pasting left for an iPhone · one picture shared from another app can be saved as a map, tests/shared-screen.test.tsx · 2026-12-28 · a new pin opens its card, and + Note there writes a note about the same thing, with the shared form. It is never asked for. Seen in a browser on a phone’s size and the closed iPhone Duo’s, tests/maps-screen.test.tsx · left: pinching, a large real screenshot and folding on an iPhone

- [~] **M3-37 · Draw maps and connect floors**
  - **Needs** — M3-36
  - **Build** — Add blank grid, freehand, walls, symbols, text, layers, undo, scale, stairs, portals, stylus input and manual fog of war.
  - **Verify** — Draw two floors, connect stairs, follow the link back, reveal an area and export a visible-only map without exposing covered areas.
  - **Evidence** — 2026-12-24 · first part, for the first release · branch claude/project-thread-2qz91e · schema 22, tests/drawing.test.ts, tests/maps.test.ts, tests/maps-screen.test.tsx · lines by hand, rooms and paths that snap to squares, erase and undo, on an empty sheet or over a picture · fog that is rubbed away and covered again, with pins under it left out everywhere, also in the Obsidian export · backup, undo and hidden parts · seen in a browser with touches, on a closed iPhone Duo’s size and a phone’s, in two themes · 2026-12-26 · second part, for the build after 92 · schema 23, tests/tidy.test.ts, tests/stamps.test.ts, tests/canvas.test.ts · lines turn into rooms, round rooms and hallways, maps grow at the edge, stamps, doors with four states and what they need, text, layers, stairs that link floors, a marker for the player, a compass, and a picture that can fade or go while the drawing stays · seen in a browser in light and dark, on a phone’s size and the open iPhone Duo’s · 2026-12-27 · third part, for the build after 98 · schema 24, tests/floors.test.ts, tests/maps.test.ts, tests/maps-screen.test.tsx · several floors on one map with a row of numbers to show one or all, each with its own fog, pins, doors and text, stairs that switch floors, buttons that turn the map, a compass that turns along and brings north to the top, and Edit on a pin’s card · seen in a browser in light and dark, on a phone’s size and the open iPhone Duo’s · left: scale, stylus and export, and all of it on an iPhone

- [~] **M3-38 · Automatic and weighted completion**
  - **Needs** — M1-15, M1-16, M3-34
  - **Build** — Implement computed progress, inclusion switches, coverage warnings, weighting, separate achievement progress, manual override and dated history.
  - **Verify** — Run the 55% example, empty category, hidden goal and duplicate link tests. Remove a target and confirm the estimate visibly updates.
  - **Evidence** — 2026-12-23 · Jest · Only known progress is built: Progress and rating says how far the player’s own to-dos are, each counted once, with hidden ones out and those without a total named. It never fills in Story or Overall. tests/known-progress.test.ts · Left: inclusion switches, weights and dated history.

- [~] **M3-39 · Custom layouts and smart collections**
  - **Needs** — M1-17, M1-20, M3-38
  - **Build** — Save home layouts, genre presets and rule-based filters. Include local What Should I Play Next? using filters, random selection and a reason.
  - **Verify** — Select unstarted owned horror games and exclude archived titles. Empty sets explain what to change. Saved rules refresh after an edit.
  - **Evidence** — 2026-12-23 · Jest and a desktop browser · Only What should I play? is built: a pick by chance from games not started, on hold, up next or to replay, by genre and platform, with the reason. tests/numbers.test.ts · Layouts for a game’s page are M3-114. Left: saved layouts for Home and rule-based collections.

- [~] **M3-40 · Review history and statistics**
  - **Needs** — M1-21, M3-34, M3-38
  - **Build** — Add first impressions, mid-game thoughts, completion and retrospective reviews, custom subratings, charts, year review and shareable visible summaries.
  - **Verify** — A replay review leaves the original rating intact. Distinguish missing duration from zero. Hidden entries never appear in a shared card.
  - **Evidence** — 2026-12-23 · branch claude/project-thread-sf91gz · tests/reviews.test.ts, tests/reviews-screen.test.tsx, tests/numbers.test.ts · Thoughts from different days (First impressions, Partway through, Looking back) sit next to the review and never replace it, and each playthrough has its own · stars for parts of a game, with names of the player’s own · Your numbers adds up time by game, month and year over every playthrough, a replay keeps a game beaten, and a session without a time is named and never counted as 0 · a picture of a year to share, with titles, times and counts only: games the player leaves out, games that hide how far they are, and the sample game’s made-up time don’t show · backup, Deleted, search and the readable copy · seen in a browser at phone size · a picture of one game to send to a friend, with state, stars, time, day, percentages, a count of achievements and a typed message, without hidden achievements, hidden percentages or anything from the notes, tests/friend-picture.test.ts, tests/friend-picture-screen.test.tsx · Left: an iPhone, and the shared pictures there

- [ ] **M3-41 · Advanced board and investigation tools**
  - **Needs** — M3-35, M2-29
  - **Build** — Support items, factions, theories, images, documents and arbitrary notes. Add time slider, grouping, filters, multiple boards, auto-layout preview, themes and export.
  - **Verify** — Rewind an alliance to its earlier state without changing the current board. Export only visible relations and endpoints.
  - **Evidence** — Pending

- [ ] **M3-42 · Reference capture and portable reports**
  - **Needs** — M1-22, M1-23, M3-34
  - **Build** — Taking things in from the share sheet is M3-82. Add an optional in-app browser, attach-to-current-entry actions, Markdown, JSON, PDF and image exports with preview and source credit.
  - **Verify** — Attach a URL from another app without losing a draft. Check exported records for broken links, attribution and spoiler leaks.
  - **Evidence** — Pending

- [?] **M3-75 · Export to Obsidian**
  - **Needs** — M1-22, M1-23
  - **Build** — Put the visible journal in an Obsidian vault as one folder of linked notes: a page for every game, character, place, discovery and map, with photos, or as a ZIP for a computer. Exporting again brings the folder up to date.
  - **Verify** — Every link leads to a note in the folder. Hidden and deleted parts leave no trace. A note changed in the vault is never overwritten or removed.
  - **Evidence** — 2026-12-23 · Jest · Every link and picture in the exported sample game leads to a file, hidden words and names are nowhere in it, a second export writes only what changed, and notes changed in the vault stay or are kept next to the new one. tests/obsidian.test.ts, tests/obsidian-screen.test.tsx · 2026-12-23 · iPhone Duo simulator · Picked a folder in Files, wrote 22 notes and the photos, and a second export changed nothing and kept a note that was edited in between. The ZIP opens. scripts/tour.py, run 51453836710 · Left: opening the folder in Obsidian, and a real iPhone. Only the current playthrough goes along.

- [?] **M3-76 · Excel export and import**
  - **Needs** — M1-17, M1-22, M1-23
  - **Build** — Export every game and what was written about it to an .xlsx file. Read the games back from it, or from someone's own .xlsx or .csv list, with a preview first and undo after.
  - **Verify** — Change a few games in Excel on a PC while the same games change in the app, then import. Only the cells changed in Excel come in. Import a list twice with no duplicate games. Hidden text never reaches the file.
  - **Evidence** — 2026-12-23 · Jest · Files made by the app, LibreOffice and openpyxl read back the same, and a list with other headings and scores out of 10 comes in. The first import adds, fills in what is empty and never deletes; the second finds nothing to add. tests/spreadsheet.test.ts, tests/spreadsheet-screen.test.tsx · Left: Excel itself, and the share sheet and file picker on an iPhone

- [?] **M3-103 · Games from Steam and Playnite lists**
  - **Needs** — M3-76
  - **Build** — Small tools on the PC that make a list from Steam, with the player's own key, or from Playnite. The app opens it, and the player picks which new games come in. Anyone can make such a list, because its format is written down in `docs/IMPORT.md`. Nothing goes through a server of ours.
  - **Verify** — Bring in a real Steam library, only the games that were played, then undo. The same list twice adds nothing twice. The key is never saved or shown.
  - **Evidence** — 2026-12-28 · Jest · lists from both tools and from another program come in, with time in hours or minutes, tests/spreadsheet.test.ts, and picking, tests/spreadsheet-screen.test.tsx · the Steam tool ran in PowerShell 7 against a pretend Steam, with a wrong key, a private profile and an unknown one, and the Playnite one against a pretend Playnite · 800 and 3,000 made-up games in a browser: import took 2 and 9 seconds, and Home opened in under a second · Left: Windows, a real Steam account, real Playnite, and an iPhone

- [?] **M3-104 · A base for shelves and more kinds of things**
  - **Needs** — M1-17, M1-24
  - **Build** — Keep how each game stands on each shelf, an emoji and an order for collections, and what kind of thing a record is, so the bookcase can use it now and another app can later. Keep the rules that don't know about games apart from those that do. `docs/FOUNDATION.md` has the design and what was left out.
  - **Verify** — Open the app over build 113 and find every game, collection and order as they were. Arrange a shelf, back up and restore, and it looks the same.
  - **Evidence** — 2026-12-28 · Jest · a journal from format 29 keeps its games, collections and order, a backup and Undo keep how games stand, and a kind this app doesn't know survives, tests/foundation.test.ts · 120 random journals with shelves in them backed up and restored the same, tests/random-player.test.ts · Left: opening it on an iPhone over build 113, and the bookcase that uses it

- [?] **M3-106 · A bookcase on Home**
  - **Needs** — M3-104, M2-61
  - **Build** — The shelves on Home are one bookcase with boards of the same height. A game is a box with a front, a back and a side. Two taps turn it from its cover to its spine and then flat, and flat ones stack up to three high. A button on each shelf turns all of it. The name of a shelf is a card right up against the board above it. Genres with two games or more get a divider on longer shelves. A held box follows the finger with some weight, the others make room, and it lands in the gap. The page only moves once the box touches the top or bottom. The last spine on a shelf leans a little. Options, Look and feel, Shelves has Bookcase and No bookcase, which is Home as it was. Dividers and names under covers can be turned off.
  - **Verify** — Turn one game and a whole shelf, close the app and find them the same. Pull a game out, up a shelf and to another one, then undo. Drag to the top edge and past it. Try a shelf with 100 games, large text, Reduce Motion, VoiceOver, light and dark themes, and both sizes of an iPhone Duo. Switch to No bookcase and back.
  - **Evidence** — 2026-12-28 · Jest · Places on a shelf, stacks, dividers, room for a held game, turning and No bookcase. tests/bookcase.test.ts, tests/bookcase-home.test.tsx · iPhone Duo simulator (52240620482), a page with six shelves and 1,000 made-up games: the slowest frame while sliding a shelf took 0.05 s, and 0.86 s on the shelves it replaces · Home on the simulator (52257373863, 52257377011): turned a shelf, moved a game to another one, opened it, the bin with Undo, and selecting · The page stays with a game that was the last on its shelf, tests/game-drag.test.tsx and in a browser · Seen in a browser at 320 to 951 points, in Midnight, Beige and Poster, and with Reduce Motion · A closed shelf has a board as thick as an open one, which Mitch asked for on build 149, seen in a browser at 390 and 951 wide · A light buzz for a gap, a turn, a drop and the bin, and a shelf slides once the box touches its side. tests/game-drag.test.tsx · Left: a real iPhone and VoiceOver

- [?] **M3-107 · Several bookcases**
  - **Needs** — M3-106
  - **Build** — Favorites and every collection are a bookcase of their own on Home, with a shelf for each play state. Their names are in one row that stays on top, with the emoji of the collection, and one tap goes there. Each bookcase remembers how far down it was and how far along its shelves were. The trash bin there takes a game out of that bookcase and never deletes it. With no favorites and no collections there is no row.
  - **Verify** — Make three collections. Scroll down in one, go to another and back. Slide a shelf there too. Drop a game in the bin and undo. Try more names than fit, large text and VoiceOver.
  - **Evidence** — 2026-12-28 · Jest · Going to a collection and back, with only its games in it. tests/bookcase-home.test.tsx · iPhone Duo simulator (52257373863): to Favorites and back to the same spot, and its bin only takes a game out · Seen in a browser at the size of a closed iPhone Duo: each one went back to the spot it was left at · Left: a real iPhone and VoiceOver

- [~] **M3-108 · Your own pictures on spines**
  - **Needs** — M3-106
  - **Build** — Change picture has a Spine box beside Cover and Banner, with the game as it stands on the shelf. A picture can be chosen, taken, pasted, or cut from the cover, then moved and zoomed in the shape of a spine. Turn is for a picture of a box lying down. A spine cut from the cover follows a new cover. Show the title brings the plain spine back. The box is not there with Simple shelves, unless the game has such a picture. Home's Show list has the emoji of each collection.
  - **Verify** — Take a picture of a real case lying down, turn it, and find it on the shelf, in a stack and in the hand. Undo it. Change the cover and see a cut spine follow. Back up, restore and compare. Try Beige, large text and VoiceOver.
  - **Evidence** — 2026-12-28 · Jest · A spine is kept, follows the cover it was cut from, comes back with Undo and is cleaned up when nothing uses it. tests/play-time.test.ts · Cutting it from the cover, zooming and going back to the title. tests/bookcase-home.test.tsx · Random journals with spines backed up and restored the same. tests/random-player.test.ts · Seen in a browser as covers, spines and stacks, and turning a sideways picture · iPhone Duo simulator (52285952639): cut one from a photo cover, turned and saved it, and it shows on the box · Left: a real iPhone and VoiceOver

- [~] **M3-109 · The back of the box, and moving many at once**
  - **Needs** — M3-107
  - **Build** — A tap on a game in the bookcase takes its box off the shelf, turns it around and brings it up close, until its back fills the page: pictures, where the player left off, its state and lists, and the small print. A large button at the bottom goes into the game. Two taps turn a game on its shelf, where one sees it happen, and more taps go on turning it. A round arrow comes up once games are selected and turns all of them. A held game grows, pops with a small shake and can be moved. Select ticks games on the bookcase, and dragging one of them moves all, with one Undo. The top game of a stack can start a new stack beside it. The trash bin peeks out of the bottom left corner and opens when something comes close. Boxes land with a little weight and dust, and nothing has to wait for a movement to end.
  - **Verify** — Look at the back of a game, change its state there and put it back. Tap twice, and five times, to turn it. Turn three selected ones. Tick three games, drag them to another shelf and into the bin, and undo both. Start a new stack and restart the app. Tap and drag quickly, before anything has come to rest. Try both sizes of an iPhone Duo, large text, Reduce Motion, VoiceOver and No bookcase.
  - **Evidence** — 2026-12-28 · Jest · The back with one tap, turning with two or more and with the button for selected ones, deleting from it, moving and deleting several with one Undo, landing one by one, a new stack that stays, and the bin. tests/bookcase-home.test.tsx, tests/bookcase.test.ts, tests/game-drag.test.tsx, tests/trash-bin.test.tsx · Seen and dragged in a browser at 390 and 951 points · iPhone Duo simulator: the back, going in from it, two taps, moving one and two selected games with Undo, the bin, and Favorites as a bookcase · Left: a real iPhone, VoiceOver by hand, and small print that is cut off on a shut iPhone Duo

- [?] **M3-78 · Face ID lock**
  - **Needs** — M1-25
  - **Build** — A lock, off until the player turns it on, that asks for Face ID or Touch ID when the app opens and each time it comes back. The iPhone's passcode opens it when that fails. It covers sheets, menus, the keyboard and the picture in the app switcher. Listen goes on under it.
  - **Verify** — Fail Face ID on purpose and open the app with the passcode. Open the app from the switcher, a shortcut and a link, and see nothing of the journal first. Turning the lock off asks too. Restoring a backup never turns it on.
  - **Evidence** — 2026-12-23 · Jest with a made-up lock · Off at first, asks both ways, says what is missing without a passcode, and nothing is read aloud from a link while locked. tests/app-lock.test.tsx · 2026-12-24 · iPhone Duo simulator · Turned on with Touch ID on the second try, after iOS gave an error on the first. The page was covered when the app came back, from a link and at a cold start, and a wrong finger offered the passcode. Run 51492206093 · 2026-12-24 · The owner's iPhone Duo, build 84 · The owner says Touch ID works. Left on that iPhone: the first tap on the switch, the passcode, the app switcher and a shortcut

- [?] **M3-79 · Report a problem**
  - **Needs** — M1-23
  - **Build** — A page in More that writes up the app version, build, phone model, iOS version, screen, text size and journal format, with what the player types. It opens an email to the app's address. Copying always works.
  - **Verify** — The page shows everything that goes along. A report made with a full journal holds no title, note or name from it. Without an email app the player can still copy the report.
  - **Evidence** — 2026-12-23 · Jest · With the sample game in the journal, the report holds the known facts and nothing else, and never the phone's own name. tests/report.test.tsx · 2026-12-27 · The owner made a mailbox for the app, and its address is in app.json · Left: sending a report from an iPhone

- [?] **M3-80 · Session timer in the Island**
  - **Needs** — M1-71, M1-23
  - **Build** — Show the open session's time in the Dynamic Island and on the Lock Screen while it runs. Press Pause stops it there too, and I'm done takes it away. The Lock Screen leaves out the game's name unless the player turns it on.
  - **Verify** — Start, leave the app, lock the phone and come back: the time is the same everywhere. Pause and see it stand still. Swipe it away and it stays away until the next start.
  - **Evidence** — 2026-12-23 · Jest · The app hands over one fixed moment to count from, a standing time while paused and nothing after the session. tests/glance.test.ts, tests/outside.test.tsx · 2026-12-24 · iPhone Duo simulator · The Island counted beside the clock, and the Lock Screen showed the same time without the game’s name. Once on a slow Mac, the part of iOS that draws timers closed and nothing showed; it has not happened again in the runs since. The Lock Screen timer now has a picture, the game’s own only when its name shows, and the same time · Left: a real iPhone

- [?] **M3-81 · Home Screen widget**
  - **Needs** — M3-80
  - **Build** — A small and a medium widget with the current game, its cover, the session's time and what's next, in the player's own words and theme. Tapping it opens the game.
  - **Verify** — Change what's next, pause, and switch games: the widget follows. Hide what's next: it is gone from the widget. Without a shared folder the widget only opens the app.
  - **Evidence** — 2026-12-23 · Jest · What's next comes from the last stopping point, else the first open to-do, else where the player stopped. Hidden words are nowhere in it. tests/glance.test.ts · 2026-12-23 · iPhone Duo simulator · Added from iOS’s own list. It showed the sample game, what’s next and the paused time, and the time was gone after I’m done · 2026-12-24 · iPhone Duo simulator · The new look with the game’s picture: the sample’s pixel art in the small and the medium one, and a photo cover filling the small one. The medium one with a photo was only partly in view · Left: a real iPhone, and whether the owner's signing tool gives the widget a shared folder

- [?] **M3-82 · Share into the app**
  - **Needs** — M1-18, M1-22, M3-80
  - **Build** — Press Pause in the share sheet of other apps, for pictures, web pages, videos and words. The app opens, asks which game, and files it as a photo, a link or a note. The game with a session on is picked already.
  - **Verify** — Share a screenshot, a page from Safari and a video link. Do it with the app closed, with a half-written note open, and with the lock on: no game shows before Face ID, and the note is still there. Without a shared folder it still arrives.
  - **Evidence** — 2026-12-24 · branch claude/project-thread-rnkqre · Jest, with a made-up share sheet · pictures, links and text go to the right place, Cancel and Undo work, and nothing is saved twice. tests/shared-in.test.ts, tests/shared-screen.test.tsx · 2026-12-24 · iPhone Duo simulator, run 51629443624 · With the app closed, a page shared from Safari opened it, asked which game and was saved as a link, and nothing stayed behind in the shared folder. · Left: a picture on the simulator, because GitHub had no free Mac for it in five tries, and a real iPhone: a screenshot, a video link, the lock on, and RyukSign’s signing

- [?] **M3-83 · Welcome back after a long break**
  - **Needs** — M2-61, M1-23
  - **Build** — When the last session was three weeks ago or more, the page behind Let's play! becomes Welcome back: where you left off with Listen, your to-dos to pick up again, earlier sessions, who's who and the controls. Its boxes shut, fill the page and move like the others. Empty ones are left out, hidden parts stay hidden, and Let's play! stays in sight. Welcome back in the Recap box opens it at any other time. From then on, days read as weeks.
  - **Verify** — Open a game last played seven weeks ago and one played this week: only the first has the new page. Tick a to-do, start, and see it as a goal. Type a goal with the keyboard open and still reach Let's play!.
  - **Evidence** — 2026-12-24 · Jest · Only the game left for seven weeks opens on it, with the last note, the session before it, four people at first and closed controls, and Let's play! starts a session. tests/welcome-back.test.tsx · 2026-12-27 · Opened from Recap a day after playing, it says when that was. That passed on the iPhone Duo simulator (52098247390) · Left: a real iPhone

- [?] **M3-84 · Controls**
  - **Needs** — M3-83
  - **Build** — What the buttons do, one on each line, for each game and shared by its playthroughs. + Controls sits beside + Link until something is written. Then it is a box, last on the page and closed until it is opened. It is in backups, search, the exports and the sample game.
  - **Verify** — Write two, open the box, close the app and see it still open. Move and hide it. Restore a backup and find them by searching.
  - **Evidence** — 2026-12-24 · Jest · Written from Wiki and guides, kept in a closed box that remembers being opened, and back after restoring a backup. tests/welcome-back.test.tsx · Left: a simulator and a real iPhone

- [?] **M3-85 · One + Note and one + To-do**
  - **Needs** — M1-15, M2-29
  - **Build** — Two buttons instead of four. + Note takes text, with a category if wanted, and a category adds what it needs, its clues and Solved. + To-do can have steps or a count. Only to-dos have a box to tick. Notes without another category show as General on the Notes tab, under the Notepad. Anything filled in is enough to save. Steps can be held and dragged.
  - **Verify** — Write each kind, give a saved note a category and take it off again. Save with the first box empty. Drag steps in the form and on the page. Older discoveries keep every word. Repeat with VoiceOver.
  - **Evidence** — 2026-12-24 · Jest · Names from other fields, a category given and taken off without losing words, drafts of notes and to-dos apart, steps moved with Undo. tests/notes-and-todos.test.tsx, tests/finds.test.tsx, tests/journey.test.tsx · 2026-12-27 · Quick add has the same steps and count, kept with the draft and saved as text where there is no to-do to hold them, and the message after saving opens what was saved. Quick add starts with the game of the session that is on, and never changes what was typed or picked. Steps typed with the keyboard up, saving and that message passed on the iPhone Duo simulator (52087735932), and so did starting with the game of the session (52098247390) · Left: a real iPhone and VoiceOver

- [~] **M3-86 · Photos album**
  - **Needs** — M1-18, M1-23, M3-82
  - **Build** — A switch in Options, off at first, that also puts every picture the player adds in an album in the iPhone's Photos. A picture that is in Photos already is added to the album and not copied.
  - **Verify** — Take, choose, paste and share a picture, and find each in the album once. Give only limited access, or take it back later: the app says what to do and the journal still saves. With the switch off, iOS never asks for access to Photos.
  - **Evidence** — 2026-12-26 · Jest with a made-up Photos · One album when several pictures come at once, nothing copied that was in Photos, a file with the same name and other contents never taken for it, and a plain message when it fails. tests/photo-album.test.tsx · 2026-12-26 · iPhone Duo simulator · The switch turns on, and a picture chosen from Photos is in the new album and not copied. The simulator stopped answering both times before a picture that isn't in Photos yet could be saved, and why isn't known. Run 52016770477 · Left: that picture, the camera, sharing from Photos, iOS's own question for access, and a real iPhone

- [?] **M3-87 · Map picture into rooms**
  - **Needs** — M3-36, M3-37
  - **Build** — Turn the picture of a flat or hand drawn map into rooms and hallways on squares, on the phone and without internet. A short row shows the main colors of the picture, and the player can say for each one whether it is Floor 1, Floor 2, both, doors or nothing. The player taps single spots that came out wrong and can change the size of the squares. The result is a new map with the same drawing tools, and the picture and its pins stay as they are.
  - **Verify** — Turn a flat fan map and a photo of a map on graph paper into rooms. Fix a wrong area with a tap, save it, then add a door, a key and an item. The page shows that it is working and can be left at any time. The first map is unchanged.
  - **Evidence** — 2026-12-26 · Jest · Made-up maps with lines, without lines, on graph paper and leaning come out square for square, taps and square sizes work, and saving leaves the picture alone. tests/map-reader.test.ts, tests/map-convert-screen.test.tsx · Seen in a browser with a real fan map of King’s Field II, which is not in the repo · Known limits: writing that touches a room can stay behind on blurry pictures, watercolor maps come out in pieces, photos from a steep angle don’t work · On the iPhone Duo simulator a made-up map was read in 9 seconds at most, down from 60, and saved with the right squares · 2026-12-26 · iPhone, build 98 · The owner turned a real fan map with a sea into rooms. The rooms came out well, but the sea was read as floor, thin slanted paths broke, the title became bits of wall and Smaller squares was off · 2026-12-27 · Jest · A made-up coast, sharp and blurry: sea, rock and title stay out, a thin slanted path stays whole, there are nine colors at most, and colors become floors and doors. tests/map-colors.test.ts · In a browser the owner’s kind of map came out right without a tap · Left: the new version on a real iPhone, and how long it takes there

- [?] **M3-88 · Read and hear what was written**
  - **Needs** — M2-62, M3-85
  - **Build** — A tap on a note, to-do, mystery, item, session, thought, review, achievement or connection opens it whole, to read. Listen and Edit sit at the top there and on characters and places, and stay in sight while scrolling. The line being read is marked, and a tap on a line reads on from it. Until then Listen is a small speaker. While it reads, five seconds back, pause, five forward, Stop and the speed are together in one low row, and only the Listen page has large buttons. The lock screen has back, pause and forward. The Notepad and notes without a game have Listen too. Hidden parts are neither shown nor said until Show once.
  - **Verify** — Open one of each from its list, the recap, search, a map and the board. Listen, pause, change the speed, lock the phone, then edit. Hide a part and listen again. Repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-26 · Jest · A long note whole, read aloud, line by line, edited and deleted, hidden parts never shown or said. tests/reading.test.ts, tests/read-screen.test.tsx, tests/every-page.test.tsx · Seen in the browser preview with a pretend voice · iPhone Duo simulator, closed, runs 52068001788 and 52071088507: the small speaker, its row, and Kitten Micro going on after five seconds back and forward · Left: a real iPhone and VoiceOver

- [?] **M3-89 · Markdown in notes**
  - **Needs** — M3-88
  - **Build** — Headings, bold, slanted, crossed out and marked words, lists, boxes to tick, quotes, code and links in anything the player wrote. Read pages show it formatted, Listen leaves the signs out, and lists and the recap show the plain words. `[[Name]]` leads to a note, character or place of the same game and follows it when its name changes. The text stays plain Markdown, as the player typed it.
  - **Verify** — Write one of each and read, hear, search, export and restore it. Rename what a link goes to. A hidden name is never offered or found by a link.
  - **Evidence** — 2026-12-27 · Jest · tests/markdown.test.ts, tests/notepad.test.ts, tests/obsidian.test.ts, tests/read-screen.test.tsx · Seen in the browser preview, dark and light · Left: a real iPhone and VoiceOver

- [?] **M3-90 · Notepad mode**
  - **Needs** — M3-34, M3-89
  - **Build** — The same journal as folders and pages, behind one switch at the top right of Home and of each game, which leads back from the same corner. A game is a folder, its tabs are the folders in it, and a note is a page that saves by itself. Formatting shows while typing, and the signs only on the line being written. Folders sit beside the page where there is room and slide over it on a phone. A to-do, a character and a place keep everything they have in the app. Nothing is stored twice, so a page can later be one file in a vault. A swipe shows and hides the folders. What is in them is held for its menu, and dragged to another place, folder or game, or into the trash bin.
  - **Verify** — Write, format, link, undo and empty a note with the keys up. Flip back in the same game. Fold an iPhone Duo while writing. Close the app in the middle of a word. Swipe the folders in and out. Drag notes in and between folders, and undo it. Repeat with VoiceOver, large text and a hidden note.
  - **Evidence** — 2026-12-27 · Jest · tests/notepad.test.ts, tests/notepad-screen.test.tsx, tests/notepad-drag.test.tsx, tests/every-page.test.tsx · Seen in the browser preview at a phone's size and on closed and open Duo sizes, dark and light, where typing shows plain Markdown · iPhone Duo simulator, closed, run 52067671953: heading, bold, boxes, a link picked from the list, Enter, Undo, a box ticked while typing, and back to the game · The same simulator, runs 52122227052 and 52126841247: a swipe hides and shows the folders, holding opens the menu, and a page dragged to another place and into another folder is saved there. Undo after that only in the browser and Jest · Left: a real iPhone, an open Duo with the keys up, and VoiceOver

- [?] **M3-91 · Share notes as PDF, TXT or MD**
  - **Needs** — M3-88, M3-89, M3-90
  - **Build** — One Share button beside Listen and Edit on everything the player wrote, and in the menus of a note and of a page in Notepad mode. It offers PDF, Text and Markdown, then opens the share sheet. A PDF shows the formatting, in black on white. A whole game and the whole journal offer the same three. Hidden parts stay out, also while Show once is on, and a note whose words are hidden can't be shared. Other pages, such as a script, can use the same files and menu.
  - **Verify** — Share a formatted note of several pages as each kind and open them in other apps. Hide a part, show it once and share again. Repeat from a list, Notepad mode, a character, a game and the backup page, and with VoiceOver.
  - **Evidence** — 2026-12-27 · Jest · tests/document.test.ts, tests/share-screen.test.tsx · The pages of a PDF seen in a computer's browser, which cuts pages its own way · iPhone Duo simulator, closed, run 52074888690: a note of three pages as PDF, text and Markdown, each with its share sheet, and the pages of the iPhone's own PDF · Left: a real iPhone, opening the files in other apps, and VoiceOver

- [?] **M3-92 · Script for a review or video essay**
  - **Needs** — M3-88, M3-90, M3-91
  - **Build** — Off until the player turns it on in Options, Scripts. Then each game has a Script tab that starts as a Review, a Video essay or Blank. A script has parts the player can add, name, move and remove, each written in Notepad mode with its length in minutes. Any note, session, character or place can be saved for the script while playing, put under a part and ticked when used, and it stays a link to the journal. Listen reads the script. Share makes one file with the script and the notes behind it. Hidden parts stay out unless the player asks for them in that one file. The app writes nothing itself and sends nothing.
  - **Verify** — Turn it on, save notes while playing, write a whole script, move and delete parts and undo it. Change a note that was used. Hide one and share. Turn the switch off and on. Restore a backup. Fold an iPhone Duo while writing, and repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-27 · Jest · tests/scripts.test.ts, tests/script-screen.test.tsx, tests/every-page.test.tsx, tests/random-player.test.ts · Seen in the browser preview at a phone's size and on closed and open Duo sizes, dark and light · Left: a real iPhone and VoiceOver

- [~] **M3-110 · Outlines for scripts**
  - **Needs** — M3-92
  - **Build** — Next to Review, Video essay and Blank, a script can start from Talking points or, behind More outlines, from Quick review, Old game today, Story and theories, My playthrough, Two games compared or Top five. An outline is only names for parts, each with a question on its empty page, and every part can be renamed, moved and removed. Talking points are for players who speak freely: short lines, counted as points and not as time. + Part offers the parts of the script’s own outline first.
  - **Verify** — Start one of each, see its questions, take a part out and find it again under + Part. Write talking points, share them and see no time in the file. Undo deleting a script, and restore a backup. Repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-28 · Jest · tests/scripts.test.ts, tests/script-screen.test.tsx, tests/random-player.test.ts · Seen in the browser preview at a phone’s size and on closed and open Duo sizes, dark and light · Left: a real iPhone and VoiceOver

- [~] **M3-111 · A timeline for each game**
  - **Needs** — M3-34, M3-37
  - **Build** — One page per game with everything in the order it happened, day by day: sessions with what was done and what was next, notes, photos, characters, places, achievements, and milestones such as Started playing and Beaten in the color of their play state. A strip on top has a bar for each day as high as the time played, and a finger along it takes the page there. Filters for sessions, notes and milestones, newest or oldest first. Long breaks are named. It opens from Recap and from the three dots on a game’s page, and stores nothing of its own.
  - **Verify** — Open it for a game with weeks of notes, slide along the strip, and compare a few days with the journal. Hide a note and see it is gone from there. Change the day a game was beaten and see Beaten move. Start another playthrough and see only that one. Repeat with VoiceOver, large text and Reduce Motion.
  - **Evidence** — 2026-12-28 · Jest · tests/timeline.test.ts, tests/timeline-screen.test.tsx, tests/every-page.test.tsx · Seen in the browser preview at a phone’s size and on closed and open Duo sizes, dark and light · Left: a real iPhone, sliding along the strip with a finger, and VoiceOver

- [~] **M3-114 · Starting layouts for a game’s page**
  - **Needs** — M1-15, M3-34
  - **Build** — A layout says which boxes a game’s page has, in what order, and which tabs it starts with. Add a game shows two, Simple and Full, and More layouts has Story, Detective, Completionist, Collector and the player’s own. Full is the page as it always was. Most add the tabs of the genre. The three dots and the end of a game’s page change it later, with Undo, and a changed page can be saved as a layout. Game page in Options picks the one for new games. Nothing written is touched, and a tab with something in it stays.
  - **Verify** — Add a game with each layout. Write an item in a Simple game and see its tab come on. Change the layout, undo it, and see the page as it was. Save a changed page as a layout and add a game with it. Check that older games look the same after the update.
  - **Evidence** — 2026-12-28 · Jest · tests/layouts.test.ts, tests/layouts-screen.test.tsx, tests/random-player.test.ts, tests/every-page.test.tsx · Seen in the browser preview at a phone’s size and on closed and open Duo sizes, dark and light · Left: a real iPhone and VoiceOver

- [~] **M3-112 · Several scripts for one game**
  - **Needs** — M3-92, M3-110
  - **Build** — New script on the Script tab starts another one for the same game, and the first stays as it is. From the second one on, their names are in a row above the parts, and each can be renamed. The one opened last shows, also after a restart. What is saved for the script waits for all of them, and a note can be used in more than one. Opening a part from search or a link opens its script. With one script the tab looks as before, with New script beside Delete script.
  - **Verify** — Start a review and an essay for one game, write in both, use one note in each, rename and share one, delete it and undo. Search for a line of the other one and open it. Update a journal that has a script, and restore an older backup. Repeat in Notepad mode, with VoiceOver and large text.
  - **Evidence** — 2026-12-28 · Jest · tests/scripts.test.ts, tests/script-screen.test.tsx, tests/upgrade.test.ts, tests/random-player.test.ts, tests/every-page.test.tsx · Seen in the browser preview at a phone’s size and on closed and open Duo sizes, dark and light · Left: a real iPhone and VoiceOver

- [~] **M3-113 · A bookcase that keeps up with the finger**
  - **Needs** — M3-109
  - **Build** — The back of a box is up close sooner: the box leaves the shelf with the tap, and two quick taps still turn it. A held game, and a group of them, stays exactly under the finger, and only its tilt follows. It grows to 105% on its shelf and is 108% in the hand. Several games land one after another, with one buzz. In a corner only one thing moves, the page or the shelf. A game that is thrown down lands harder than one that is laid down. Turning selected games has one Undo, and after an Undo games travel back to the shelf they came from.
  - **Verify** — Tap once, and twice at different speeds. Swing one game and four around. Drop gently and hard. Hold a game in each corner. Turn four selected games twice and undo it. Repeat with Reduce Motion, and on both sizes of an iPhone Duo.
  - **Evidence** — 2026-12-28 · Jest · Taps, corners, landings, Undo for turning a group, and games that travel back. tests/shelf-taps.test.ts, tests/game-drag.test.tsx, tests/bookcase.test.ts, tests/bookcase-home.test.tsx · Tapped and dragged in a browser at 390 points · iPhone Duo simulator: dragging, and the page stays still under a held game · Left: a real iPhone

- [~] **M3-115 · Keep notes in Obsidian**
  - **Needs** — M3-75, M3-89
  - **Build** — A switch in Options, Obsidian, off by default. It asks for the vault and keeps the player’s notes there as files, one folder for each game. New games get theirs by themselves. What is written in Obsidian comes into the app when it opens, and the other way round. A new file becomes a note, character or place, and a new file name a new name. The app keeps its own copy, a note that changed on both sides is kept twice, and a missing file deletes nothing. To-dos, maps and play time are there to read only. Off leaves the files and has everything in the app. The page says when the folder can’t be opened. It takes the place of the export into a vault, and the ZIP stays.
  - **Verify** — Write in both, also in the same note, and lose no word. Delete, rename and move files in Obsidian. Take the whole folder away and put it back. Restart the phone. Hide a part and find it nowhere in the vault. Try it with a vault in iCloud Drive and one on the iPhone.
  - **Evidence** — 2026-12-28 · Jest · Random changes on both sides of 400 made-up journals lose no word and show no hidden part. tests/vault.test.ts, tests/random-vault.test.ts, tests/obsidian-screen.test.tsx · iPhone Duo simulator (52387167928): every note and picture arrived in the vault picked in Files, words written there while the app was closed came in after a restart, a new note went out, the ZIP was whole, and switching off left the files · Left: real Obsidian, iCloud, and a real iPhone. iOS may keep the folder from the sideloaded app, so that waits for TestFlight.

- [~] **M3-116 · A clearer back of the box, and one chosen game**
  - **Needs** — M3-113
  - **Build** — The six buttons for the play state on the back become one icon beside the title, in the color of the state. It opens the same choices as on a game's page. Favorite, Up next and More are small icons under it. The small print and the bar code always show, also on a shut iPhone Duo. A game that is held and let go without moving it is chosen: it gets the accent's outline, and the round arrow turns it. Only one at a time. A tap on another game brings up its back as usual, and a tap on the empty shelf ends it. Select is for several, and starts with the chosen one.
  - **Verify** — Look at the back of a game with a long title and two pictures on a shut iPhone Duo. Change its state, Favorite and Up next there. Hold a game, let go and turn it twice, then tap another. Hold one and drag it. Try large text and VoiceOver.
  - **Evidence** — 2026-12-28 · Jest · The state from the back, and choosing, turning and letting go of one game. tests/bookcase-home.test.tsx · Seen in a browser at 382, 390, 466 and 951 points · iPhone Duo simulator, 20:15 UTC, run 52372309405: choosing a game with a hold and turning it, dragging, selecting several, and the list. Home passed on its second try, because the first page came up late · Left: a real iPhone, large text and VoiceOver

- [~] **M3-117 · The box opens like a case**
  - **Needs** — M3-116
  - **Build** — Open on the back of a box makes it a real case: it moves away and turns its opening side to the player, waits, clicks, and swings open on a disc or a cartridge and a booklet with the cover, which grows into the game's page. Back does the same in reverse, a good deal faster and without the wait, and ends on the back of the box. The owner picked medium speed, a long wait before the click and a thick case. It lies down on tall screens and stands on wide ones. Some dust comes out on the click, more after a long time away. The page has the same Back as any other, in the strip on iPhone Duo. With Reduce Motion the page opens as before. The back itself is in the colors of the cover, also for the player's own pictures. A wide one has a quick note, the stars, Change cover and Edit details, and a narrow one has a button for the quick note. It clicks with the owner's own recordings of a case, the softer cut of them, and Look and feel also has the crisp one and a deep VHS case. Boxes no longer have the color of their play state around them, unless that is turned on in Look and feel. A selected game glows white in every theme.
  - **Verify** — Open a game from its back and go Back, on a shut and an open iPhone Duo, and fold it in between. Do it again with Reduce Motion. Write a quick note and undo it. Give stars and a new cover from the back, and look at its colors with a photo as the cover. Hold a game and let go, and select a few, on Beige and Midnight.
  - **Evidence** — 2026-12-28 · Jest · The movement from any moment and back, where the case starts and ends, contrast in every theme, a quick note with Undo, and Open and Back on Home. tests/opening-case.test.ts, tests/bookcase-home.test.tsx · Seen in a browser at 390, 466 and 951 points · iPhone Duo simulator, 23:32 UTC, run 52402091277: Open and Back from the back of a box, and the white glow on a chosen game. Its pictures came too late to show the case while it moves · 2026-12-29 · Jest · The Home tab puts a box back instead of scrolling the shelves behind it. tests/bookcase-home.test.tsx · iPhone Duo simulator, runs 52437001785 and 52439911228: the shelves stay where they are after a box goes back · Left: the look of the moving case on iOS, a real iPhone, how the click sounds there, large text and VoiceOver

- [~] **M3-118 · A box for each console**
  - **Needs** — M3-117
  - **Build** — In the bookcase each game has the kind of box its console had, 14 kinds with the real width, height and depth, and never thinner than its name needs. Every board stays as far from the next, and a large box never lies on a smaller one. The front is laid out like the best-known box of that console, with made-up company and console names, own logos and a joke about that box, and the cover itself stays clean. Spines have the console's name on top and the title larger. The case has the color of the console's cases and holds a disc, a cartridge, a card or a floppy. The real system always shows on the front and the back. A game without a console gets the everyday case and says PP. One switch in Options, Shelves turns all made-up names and logos off, and one line in the code takes them out for everyone. A tap while a case opens goes straight to the game.
  - **Verify** — Look at a shelf with games of many consoles as covers, spines and stacks, on a shut and an open iPhone Duo. Drag boxes of different sizes between shelves and onto stacks. Open a cardboard box and a case, and tap while it opens. Turn the joke names off.
  - **Evidence** — 2026-12-29 · Jest · Sizes, stacks, a logo for every console, and real names with the switch off. tests/box-kinds.test.ts · Seen in a browser at 390, 466 and 951 points: all 34 consoles as covers, spines and stacks, the tap that skips, the switch, and the opening of six kinds of box, shut on all sides until the click · iPhone Duo simulator, checks Bookcase and Bookcases, run 52435490573: games stand, turn, move, open and shut in the everyday case, none of them had a console · iPhone Duo simulator, check Console boxes, run 52451108354: NES, Genesis, PlayStation, PlayStation 2 and Game Boy boxes as covers, spines and stacks, and each of them opened and shut to its back · Left: a real iPhone, dragging boxes of different sizes there, a trademark check of the names before the app is sold, cardboard with an opening of its own, because it opens like a case for now

- [~] **M3-119 · The current game on a stand beside its console**
  - **Needs** — M3-118
  - **Build** — The game being played stands on a shelf of its own on top of the bookcase, on a wooden stand, with a parody of its console and a monitor beside it, wires and all. It takes the place of the Now playing box there, and the list keeps that box. A see-through copy stays on the game's own shelf. Playing opens the box over the console, the game goes in, the switch goes on, and its page grows out of the monitor. Back does the reverse. A tap skips it. A tap on any game holds its box up: turn it, open it, Play or Summary, which is its back. The back is rearranged for a square play button, the goals, Start session and more that is useful. Goals belong to the game and carry over from one session to the next, and Start session only starts. Another shelf takes a dragged game only after a short hold, a round arrow turns a game, and dropping one on a small console plays it. Shelves have a little of the color of their state, and Playing has a controller as its icon.
  - **Verify** — Update a journal from build 163 with goals in an open and an ended session, and lose none. Play from the stand, from a box in the hand after scrolling far down, and from the small console, with games of several systems. Drop a game too early and on another shelf. Do it all with Reduce Motion, with VoiceOver, with the joke names off and with 300 games.
  - **Evidence** — EVIDENCE

- [~] **M3-120 · Add a game to a collection by its name**
  - **Needs** — M3-119
  - **Build** — A carried game that is held for a moment over the name of another bookcase, in the row on top, is added to it and stays on its own shelf. The name lights up, a sign says Hold for and then Add to, and one Undo takes it out again. Several selected games work the same way. A bookcase that has the game already does nothing. Collections in the menu of a game does the same without dragging.
  - **Verify** — Add one game and then three to a collection and to Favorites, and undo both. Let go too early. Drag past the names to the small console.
  - **Evidence** — 2026-12-29 · Jest · Held long enough, too short, and over the name it came from. tests/game-drag.test.tsx · Seen in a browser at 466 points: a game added to a collection · Left: a real iPhone

- [~] **M3-93 · Your year in games**
  - **Needs** — M3-40
  - **Build** — Show the games played month by month and as one list, with what was beaten and its stars, also for players who never use the timer. Months come from play time, changes of play state and what was written, and can be corrected by hand. A look back at the end of the year, with a picture to share.
  - **Verify** — Fill a year without the timer. Correct a month, add a game from an earlier year, replay a game, hide progress, and restore a backup. Repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-27 · tests/year.test.ts, tests/numbers-screen.test.tsx, tests/state-changes.test.ts, tests/reviews-screen.test.tsx · Every change of play state is kept with its day, and Beaten fills in Finished on · a year by month with covers, stars and a check where a game was beaten, or as one list, filled in without the timer · recorded time for the year, each month and each game, in the look back and on its picture, and nothing where there is none · months corrected by hand, also for years before the app and without knowing the month, with Undo · Finished on takes only a month or a year too, in the app, Excel and Obsidian · a look back with favorites and what stood out, a box on Home from December 26 through January, and a picture to share with the covers the player picked · hidden progress never shows as beaten · backup, Deleted and the sample game · seen in a browser at the sizes of a phone and a closed iPhone Duo · Left: an iPhone, the shared picture there, VoiceOver and large text

- [?] **M3-94 · Arrow that closes the keyboard**
  - **Needs** — M2-26
  - **Build** — While typing in a box of a few lines, an arrow at its right side puts the keyboard away and keeps the words. It was a checkmark first. The microphone is at the left side and never moves. The arrow slides up from under the edge of its place once the keyboard is there, and never falls into it. In large text boxes and Notepad mode the same arrow is at the right end of the bar over the keys (M3-100). One line and numbers have Done on the keyboard.
  - **Verify** — Type in Game notes, Notepad mode, a new note and a box of two lines, tap the arrow, and check the words. Write more than fits. Do it while the microphone listens, on number keys, with VoiceOver and with large text.
  - **Evidence** — 2026-12-27 · Jest · The checkmark shows only while typing, closes the keyboard and keeps the words, and comes up only after the keyboard has. tests/field.test.tsx · Seen in the browser preview with a pretend microphone · iPhone Duo simulator: the checkmark and Done close the keyboard and the words stay. A film of Game notes shows the checkmark coming after the keyboard, never before it · Left: a real iPhone and VoiceOver

- [?] **M3-95 · Names from a picture of the screen**
  - **Needs** — M2-62, M3-85
  - **Build** — From a picture, beside the button that adds an item, power, character or place, takes a photo, a screenshot or a copied picture of the game’s screen. The iPhone reads the words by itself, without a server. A list shows what is new, what is there already and what might be the same, and nothing is saved before the player checks it. The picture fills the screen first, with a mark on what was found. Boxes dragged over it, as many as the player likes, read only those parts. An item keeps how many there are. One Undo takes all of it back.
  - **Verify** — Read an item screen from a TV, a handheld and a screenshot. Read it again and get no duplicates. Change an amount, correct a name, read a part, and undo. Repeat for characters, places and powers, in airplane mode, and with VoiceOver.
  - **Evidence** — 2026-12-27 · Jest · The list, answers, amounts, saving in one step, Undo, drafts and hidden names. tests/screen-text.test.ts, tests/screen-list.test.ts, tests/from-picture-screen.test.tsx, tests/random-player.test.ts · Apple’s reader on a Mac with macOS 15 read made-up menus from the front right, also one with gear, stats and buttons · Seen in a browser with those words · On the iPhone Duo simulator a photo without words was chosen and read, and the page answered · Known limits: icons aren’t recognized, small text from the side or far away fails, a lone small digit can be missed · 2026-12-27 · iPhone Duo, build 103 · The owner read an equipment screen. The words were right, but the first read missed the whole list of what was worn, and a box around it found it. Dragging the box pulled the page down · Since then the reader also looks at six pieces of the picture, and the boxes are drawn on a page that can’t be pulled down. Tests, and seen in a browser. On the iPhone Duo simulator two boxes were drawn on a photo without words, a swipe down left the page open, and both were read. Apple’s reader on macOS 15 found all nine names of made-up equipment screens in the pieces alone · Left: that on the iPhone, and a photo of a TV

- [?] **M3-96 · Change many games at once**
  - **Needs** — M2-26
  - **Build** — Select under Home’s title, or in the menu of a held game, starts picking games. Every shelf then opens into a grid, or the list gets boxes to tick. All takes a shelf, and Select all takes what Show lists. One button opens the menu of a held game for all of them: play state, Favorite, Up next, collections, archive and delete. Each change is saved in one step and has one Undo. Many games marked Beaten keep Finished on empty and don’t count as played that day.
  - **Verify** — With 200 games, pick some from several lists, change each thing and undo it. Start from a game far down the page and find it still in sight. File games in a new collection. Leave for another tab. Fold an iPhone Duo while picking, and repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-27 · Jest · tests/many.test.ts, tests/select-many.test.tsx, tests/random-player.test.ts · Seen in a browser with 200 made-up games at the sizes of a phone and a closed and an open iPhone Duo · On the iPhone Duo simulator, picking from a held game, changing two games at once, Undo and dragging a game passed (52098446943) · Left: an iPhone, VoiceOver and large text

- [?] **M3-97 · What you did and where you're going**
  - **Needs** — M2-61, M3-83, M3-85
  - **Build** — The recap, Welcome back, Now playing, Listen and the end of a session show what you did and where you were going as two clearly separate things. Update on the Recap box changes either at any time, without a session. Where you're going is typed or is an open to-do. When that to-do is ticked, it moves to what you did, and the recap asks where to next. What was done is only added to, never overwritten.
  - **Verify** — Update without a session, with only one of the two and with both. Pick a to-do, tick it, undo, rename it and delete it. End a session without saying what’s next. Hide the to-do. Restore a backup and open a journal from the build before. Repeat with VoiceOver and large text.
  - **Evidence** — 2026-12-27 · Jest · Updating, linking, ticking, Undo, drafts, hidden parts, backup and upgrade from the schema before. tests/going.test.ts, tests/going-screen.test.tsx, tests/journey.test.tsx, tests/random-player.test.ts · Seen in a browser at iPhone and iPhone Duo sizes, in Beige and Midnight · On the iPhone Duo simulator, Update saved both and a ticked to-do moved to what you did (52094079604), and a whole session, Listen and Welcome back passed (52086803236) · Left: a real iPhone and VoiceOver

- [?] **M3-98 · Try it here**
  - **Needs** — M3-37, M3-85
  - **Build** — An item, power or code lists the locked doors and open notes that say they need something like it, and the message after saving a new one says how many. A tap opens the spot, and the X takes a wrong one off the list. Come back to puts what you may have the answer for first. It only suggests: nothing is opened, solved or linked by itself.
  - **Verify** — Add a key after writing down a door and a chest that need one. Add one that fits nothing. Take a wrong one off, undo, and look again. Hide the note or its needs, and see no trace of it. Repeat with a door on another floor and under the fog, and with VoiceOver.
  - **Evidence** — 2026-12-27 · Jest · Matching, floors, hidden parts, taking one off and Undo. tests/going.test.ts, tests/going-screen.test.tsx · Seen in a browser at iPhone and iPhone Duo sizes · Known limit: it compares words, so a note that says “something round” never finds the “Moon disc” · On the iPhone Duo simulator a new key found its chest, and the X took it off (52094079604) · Left: a real iPhone and VoiceOver

- [?] **M3-99 · Player, levels and badges**
  - **Needs** — M3-93
  - **Build** — A pixel player the owner drew the shape of, with a tab of their own between Quick add and Options. Hair, hats, clothes, whole outfits and things to hold can be picked, and some come with levels. Only finished games raise the level: one, two, three, four, and then five games for each. Games finished before the app count up to level 5. Nine badges are for things such as drawing a map or coming back after six months. The player waves when a session ends and cheers at a new level. No streaks, reminders or comparing, a level never goes down, and one switch hides all of it.
  - **Verify** — Finish a game, undo it, and finish it again. Delete it forever, and the level stays. Start another playthrough and finish that. Restore a backup from before. Turn it off, finish a game, and turn it on again. Look in every theme, with large text, VoiceOver and Reduce Motion.
  - **Evidence** — 2026-12-27 · Jest · Levels, undo, deleting, playthroughs, older journals and backups, locked choices, the switch, and a picture for every choice. tests/player-level.test.ts, tests/player-screen.test.tsx · Seen in a browser at iPhone and iPhone Duo sizes in Midnight, Beige and One-Bit · The iPhone Duo simulator (runs 52086667780, 52093183678 and 52096769341) had the four tabs with room for Last game and Back, also with large text, saved a new look, and showed the message for a finished game, took it back with Undo and waved after a session · The owner said “I like it now” to the seventh round of pictures · Left: a real iPhone and VoiceOver

- [?] **M3-100 · Large text boxes open over the page**
  - **Needs** — M2-26, M3-90, M3-94
  - **Build** — A tap on a large text box slides it up over the page, and a strip of the page stays in sight above it. The box ends at the keyboard, or at the end of the screen while that is away. A small arrow on top, or a tap on the page behind, brings it back down. One bar over the keys slides sideways and has the switch to Notepad mode, the microphone, Listen, Undo and Markdown, with an arrow at its end that only closes the keyboard. The switch opens the same words with the cursor in the same spot, also before they are saved, and App mode leads back. Listen reads what was written, or only what is selected, right there. Quick add and the forms have the game, the kind and Save in one row on top. Small boxes stay as they are.
  - **Verify** — Write in Game notes, Quick add, a new note, a to-do and a page that slid up. Put the keys away and bring them back. Switch to Notepad mode and back in the middle of a new note. Listen to all of it and to a selected line. Write more than fits. Fold an iPhone Duo while writing. Repeat with VoiceOver, large text and Reduce Motion.
  - **Evidence** — 2026-12-27 · Jest · Opening, both ways down, the words of a form in Notepad mode and back, the width of the bar's buttons. tests/writing-sheet.test.tsx, tests/key-width.test.ts, tests/notepad-screen.test.tsx · Seen in the browser preview at the size of a closed iPhone Duo with a pretend keyboard · iPhone Duo simulator (52151562044, and 52217988027 on the last code): the box, the bar, both arrows, Quick add, Notepad mode and the text boxes of about 26 pages, also with the largest text · Films there (52208060883): the keyboard starts before the box, stays up to Notepad mode and back, and starts as the page changes after a tap in Notepad's words · Left: a real iPhone and VoiceOver

- [?] **M3-101 · Phonon in place of Kitten Micro**
  - **Needs** — M2-63
  - **Build** — Phonon 31M takes the place of Kitten Micro next to Kokoro. It works with everything Listen does: five seconds back and forward, speed, How to say it and a locked phone. Whoever has Kitten Micro gets the phone’s voice until they pick another, and its room is freed. Phonon hides before iOS 18.
  - **Verify** — Get it on Wi-Fi, also with little room left, and close the app in the middle. Listen to a long recap with the phone locked. Jump, change the speed, and switch to Kokoro and back. Update from a build with Kitten Micro, and check that its room is freed and Listen offers a voice.
  - **Evidence** — 2026-12-27 · Jest · The download, getting it ready, no room for it, talking, jumping, speed, the settings, and room freed from older voices. tests/voice-download.test.tsx · Simulator run 52136076024, iPhone · Phonon was offered, downloaded, unpacked and read a recap in Listen, at other speeds and after jumps, and the voices switched to Kokoro. Speech recognition got every word of its recording right. It took 0.23 seconds for each second of speech there, and about 105 MB of room · Left: a real iPhone for speed, heat, a locked phone and how it sounds

- [?] **M3-102 · Choose from more voices, British ones too**
  - **Needs** — M3-101
  - **Build** — The Voice page lists each engine with its size, one of them as the app’s pick. Every voice can be heard before anything is downloaded. Phonon has eight speakers, Kokoro six and Pocket seven, and fifteen of them are British. Pocket is a folder of many files, and a download that breaks goes on where it stopped. Kokoro’s British speakers say words the British way, worked out from the American word list by rules in `src/domain/british.ts`, so no second list ships. The owner tries them on the iPhone and takes out what doesn’t hold up, as with Qwen3. Every engine has to have a license for a paid app and leave the graphics chip alone, because iOS keeps that from an app while the phone is locked.
  - **Verify** — Hear the voices without a download, also in airplane mode. Get one, pick a British voice, and listen to a recap with names from a game. Remove it again.
  - **Evidence** — 2026-12-27 · Jest · Hearing a voice first, picking a British one, and British sounds for common words. tests/voice-download.test.tsx, tests/read-aloud.test.ts · Of the 10,049 most common words that a separate British list also has, the rules gave the same sounds for 79% and nearly the same for 92%. Speech recognition got every common word of the samples right · Simulator run 52155698991, iPhone · Phonon and Kokoro were downloaded and read a recap, also with Kokoro’s British Emma. Speech recognition got every word of hers right · Jest · A voice of many files, a broken connection, one that can’t run and one that was stopped · 2026-12-28 · Simulator run 52209425216, iPhone 17 · Phonon, Kokoro, British Emma and Pocket were downloaded and read a recap to the end. Work for each second of speech there: Phonon 0.23 seconds, Pocket 0.79, Kokoro 1.37. Qwen3 did not get ready · Voice test app, run 52197652843, simulator · All five engines read, with 0.18 seconds of work for Phonon, 0.76 for Pocket, 0.91 for Kokoro and 5.56 for Qwen3 · Code in the app before compression: Pocket 0.3 MB, Qwen3 1.0 MB, Phonon 4.1 MB, and 19.5 MB for the engine under Kokoro, which was there before · Voice test app 25 on the owner’s iPhone Duo, iOS 27.3, one minute each · All kept up without a gap. Work for each second of speech: Phonon 0.03 seconds, Pocket 0.13, Kokoro 0.40, Kokoro on Core ML 0.06, Qwen3 0.53. Phonon, Pocket and Kokoro also made speech while the phone was locked or the app away · The owner heard Kokoro on Core ML keep talking on the locked iPhone Duo, in the test app · Simulator run 52235561278, iPhone 17, with Kokoro on Core ML and Pocket on the processor alone · Phonon, Kokoro, British Emma and Pocket were downloaded and read a recap to the end, and speech recognition got every word right. Work for each second of speech there: Phonon 0.20 seconds, Pocket 0.84, Kokoro 0.90 · Left: the voices in Listen itself on a real iPhone

- [~] **M3-105 · Small sounds**
  - **Needs** — M1-73
  - **Build** — Small sounds for handling things. Picking up is cloth, making room a card, putting down a tap on wood, turning a game a page that flips, opening and shutting leather, and saving a note a card. Ticking something is a pencil, and what goes in the trash bin lands with a soft thump. One switch turns them off. None play in silent mode, over Listen or while the microphone listens, and music from other apps goes on.
  - **Verify** — Move, open, save and tick things and drop one in the trash bin with the sound on, in silent mode, with music playing and while Listen reads. Turn the switch off. New sounds are heard on a page before they go in the app.
  - **Evidence** — 2026-12-28 · Jest · picking up, the trash bin, a tick, a box, a saved note, never the same file twice in a row, and the switch. tests/sounds.test.tsx · The owner heard all of them on a page and picked these · iPhone Duo simulator, run 52245948313: iOS took every file. Run 52252164848: dragging a box and dropping a game in the bin work with the sounds on · Left: a real iPhone, where someone can hear them. Turning a game comes with the bookcase

- [ ] **M3-64 · Long-form audio and transport**
  - **Needs** — M3-34, M2-62, M2-63
  - **Build** — Add character, personal story and retrospective modes, chapters, section jump, saved resume point and accurate 15-second skip in both directions when supported. Keep timed playback distinct from sentence navigation.
  - **Verify** — Resume after a cold launch. Verify seek position against timed audio. Changing visibility invalidates stale audio. Confirm the retrospective never crosses into a blind replay.
  - **Evidence** — Pending

- [ ] **M3-43 · Apple shortcuts and hands-free controls**
  - **Needs** — M2-26, M2-27, M2-62
  - **Build** — Expose capture, end session and recap through optional App Intents, Shortcuts, Siri, widgets and Action Button where supported. Retain in-app equivalents.
  - **Verify** — Test device lock, unspecified active game and denied permissions. A locked screen never reads a private recap without user intent and authorization.
  - **Evidence** — Pending

- [ ] **M3-65 · Siri and device validation**
  - **Needs** — M3-43
  - **Build** — Test Play Recap, Read Objectives, Read Discoveries, Capture Discovery and End Session through supported App Intents. Document exact verified phrases, shortcuts and limitations.
  - **Verify** — Run case P on a physical phone. Ambiguous names trigger selection. Locked requests require appropriate authorization. Unsupported commands have an in-app alternative.
  - **Evidence** — Pending

### M4 · P3 · Optional connections

- [ ] **M4-44 · Wiki directory and search templates**
  - **Needs** — M1-22, M2-33
  - **Build** — Build a curated game, edition and language directory with validated links for Fandom, independent wikis, wiki.gg, Japanese sources, GameFAQs, Steam guides and videos. Allow custom sources.
  - **Verify** — The Japanese and US editions use correct search terms, user preferences survive updates, and malformed templates are rejected.
  - **Evidence** — Pending

- [ ] **M4-66 · LASTSAVE.gg link pilot**
  - **Needs** — M1-22, M2-33
  - **Build** — Assess optional external game links and provider rules. Test edition matching, supported titles and user-selected checkpoints with neutral labels. Never imply a partnership or transmit private notes.
  - **Verify** — Run case Q. The Silent Hill 2 remake is never selected for the original. Verify cancellation, unsupported title, offline fallback and no unrequested preview.
  - **Evidence** — Pending

- [ ] **M4-45 · Authorized wiki autofill and portraits**
  - **Needs** — M2-29, M3-34, M4-44
  - **Build** — Pilot one permission-cleared source. Match name plus edition, present candidates with minimal safe context, allow field selection and preserve source and license per field. Handle artwork separately.
  - **Verify** — Import an item name without acquiring its hidden lore. Reject a false identity, preserve a custom portrait, and undo an approved merge. No permission means links only.
  - **Evidence** — Pending

- [ ] **M4-46 · RetroAchievements read-only progress**
  - **Needs** — M2-30, M2-33, M3-34
  - **Build** — Verify access, secure credentials, reconcile platform and game IDs, cache results, separate Hardcore and Softcore and hide secrets. Allow turning a visible achievement into a local objective.
  - **Verify** — Test wrong edition, revoked access, duplicates and rate limits. Local completions never modify official progress. Preserve the last synced timestamp.
  - **Evidence** — Pending

- [ ] **M4-47 · Playnite library import**
  - **Needs** — M1-17, M1-24, M2-33
  - **Build** — Start with previewable local export/import using a read-only extension. Map platform, IDs, categories, dates, playtime, ratings and optional permitted covers. Resolve editions individually.
  - **Verify** — Import identical data twice with no duplicate games. Retain user overrides. Do not transmit installation paths, credentials or executable arguments.
  - **Evidence** — Pending

- [ ] **M4-48 · Playnite session companion**
  - **Needs** — M4-47, M0-08
  - **Build** — Use start and stop events for an opt-in journal prompt, elapsed time and next-launch recap. Store an offline queue and stable event IDs. Allow Skip and Remind later.
  - **Verify** — Re-send a stop event after a crash. One session exists. A missing stop event prompts for correction rather than inventing an overnight session.
  - **Evidence** — Pending

- [ ] **M4-49 · On-device assistance and provider settings**
  - **Needs** — M1-23, M2-27, M2-33
  - **Build** — Benchmark available local models. Add explicit optional provider selection, secure key handling, revocation, minimum context preview, cost controls and off switch. Test one approved user-funded route before adding more.
  - **Verify** — Run with no provider, invalid key, timeout, unsupported device and revoked permission. No journal record depends on successful inference.
  - **Evidence** — Pending

- [ ] **M4-50 · Assisted voice parsing and connections**
  - **Needs** — M2-29, M4-49
  - **Build** — Propose structured fields from transcripts and suggest relevant past entries. Require user approval and show original words with linked evidence. Keep hypotheses tentative.
  - **Verify** — A key and door with matching marks yield a possible link. Rejecting it creates no fact. Unknown NPC spelling remains editable.
  - **Evidence** — Pending

- [ ] **M4-51 · Narrative recap and journal questions**
  - **Needs** — M3-34, M4-49
  - **Build** — Offer quick, full, story, exploration, objective and character modes, read aloud, and cited answers to questions about personal notes. Require dates and source IDs.
  - **Verify** — An unsupported question yields “I couldn’t find that in your notes.” All cited links open the correct run. Verify a hidden canary never enters the request.
  - **Evidence** — Pending

- [ ] **M4-52 · Progressive hint ladder**
  - **Needs** — M4-45, M4-51
  - **Build** — Separate journal retrieval from opt-in guide assistance. Advance one requested level at a time. Treat guide content as untrusted. Keep the journal-only path independent of online access.
  - **Verify** — Test all levels on a synthetic puzzle. No answer without adequate evidence. Direct solution requires deliberate confirmation. Test hostile guide instructions and spoiler leakage.
  - **Evidence** — Pending

- [ ] **M4-67 · Licensed story recap integration**
  - **Needs** — M4-66, M3-64
  - **Build** — Only with a documented agreement and supported interface, offer a player-confirmed story checkpoint and labeled external recap. Evaluate Complete Refresher only if rights permit combining segments. Support removal and revocation.
  - **Verify** — Record permission per capability and test case R. Without permission keep this task pending or blocked. A mock or outbound link does not verify it.
  - **Evidence** — Pending

- [ ] **M4-68 · Conversational journal mode**
  - **Needs** — M4-50, M4-51, M3-64
  - **Build** — Opt-in questions and follow-ups over approved notes. Resolve references in the current exchange. Preview voice writes and require confirmation, correction or cancel. Leave Siri optional.
  - **Verify** — Run case S. A repeated request does not double a counter. Reject unsupported answers and ambiguous names. Stop listening on cancel and discard stale context on run change.
  - **Evidence** — Pending

### M5 · P4 · Expansion

- [ ] **M5-53 · Android client and release validation**
  - **Needs** — M2-33
  - **Build** — Reuse portable code. Test Android navigation, permissions, voice, file access, signing, device storage and current store testing requirements.
  - **Verify** — Restore an iPhone fixture on Android and back. Record platform-specific exceptions and physical device results before publishing.
  - **Evidence** — Pending

- [ ] **M5-54 · Windows, macOS and optional Linux clients**
  - **Needs** — M1-24, M2-33
  - **Build** — Evaluate a shared desktop UI, keyboard shortcuts, quick capture, pasted screenshots, optional overlay, offline transfers and Playnite integration. Explore Steam Deck ergonomics separately.
  - **Verify** — Open a portable backup, edit offline, export and restore on mobile. A global shortcut never steals keys when disabled. Avoid process injection.
  - **Evidence** — Pending

- [ ] **M5-55 · Optional cloud sync and backup**
  - **Needs** — M1-24, M3-34, M2-33
  - **Build** — Validate demand and budget first. Sync records and attachments with resumable uploads, deletion history, conflicts, quotas, version history and export on cancellation.
  - **Verify** — Two offline edits on separate devices survive reconnect. Recover a deleted image, revoke a device and cancel service without losing the local journal.
  - **Evidence** — Pending

- [ ] **M5-56 · Other platform achievements and libraries**
  - **Needs** — M4-46
  - **Build** — Independently assess Steam, Xbox and PlayStation access. Respect each provider's permitted capabilities, caching and secret data policies.
  - **Verify** — Document eligibility and failure modes per provider. A denied provider has no broken controls or fabricated progress.
  - **Evidence** — Pending

- [ ] **M5-57 · Shareable templates and packs**
  - **Needs** — M2-30, M3-38, M3-39, M3-42
  - **Build** — Version personal templates for game setup, blank journals, checklists, custom achievements and completion weights. Begin with file exchange. Consider hosting only after moderation and rights review.
  - **Verify** — Preview a pack with hidden milestones. No existing notes are overwritten, no untrusted scripts run and no future spoilers appear.
  - **Evidence** — Pending

- [ ] **M5-58 · Wishlist prices and reminders**
  - **Needs** — M1-17, M2-33
  - **Build** — Add desired price, currency, country, store, physical preference and release reminders. Add live history, links or sale alerts only with authorized feeds.
  - **Verify** — Do not mix regions, currencies or physical and digital offers. Display source and time, handle stale data and provide opt-out.
  - **Evidence** — Pending

- [ ] **M5-59 · Paid features and managed inference**
  - **Needs** — M2-33, M4-49
  - **Build** — Evaluate a permanent unlock, optional managed AI and cloud service separately. Model costs from pilot data. Provide restore, entitlement checks, quotas and cancellation flows before charging.
  - **Verify** — Test offline access, invalid purchase, cancellation, refund and exhausted budget. Existing notes, local backups and manual workflows stay available.
  - **Evidence** — Pending

- [ ] **M5-60 · Shared journals and annual highlights**
  - **Needs** — M3-40, M5-55, M5-57
  - **Build** — Explore opt-in co-op journals, granular visibility, invites, revocation and player-selected recap cards. Keep all ordinary journals private.
  - **Verify** — A collaborator cannot see concealed material, private notes or subsequent edits after revocation. Warn that previously copied exports cannot be recalled.
  - **Evidence** — Pending

## 6. Detailed feature notes for later milestones

### Relationship board

Start with a portrait tray and an empty canvas. Tap to add or drag a character onto it. Drag from a visible handle on one card to a second card. A small editor asks for a label, direction, certainty and optional evidence. Save one edge. A drag from the card body moves it. A drag on empty space pans. Provide tap-first, tap-second and list-based alternatives. Esc or Cancel abandons the preview. Give zoom, fit, reset view, undo and redo distinct controls.

Store the relationship independently from its layout. A board has positions for selected nodes and a viewport. Multiple edges can describe the same two people at different dates or in different ways. Warn about accidental duplicates, self-links and missing endpoints. Removing a card from a board should leave the character in the journal. Deleting the underlying relationship asks what will change. A group is a valid endpoint.

Offer labeled presets for family, ally, enemy, romantic link, affiliation, loyalty, former connection, suspicion and custom. Suggested styles are solid for confirmed, dashed for suspected, dotted for a theory and a broken line for former. Direction conveys who serves whom. Color is adjustable. Show observations and dates when a string is tapped. Use valid-from and valid-until session references for a historical slider. Never let future names leak into past views. Later styles include modern dark, corkboard and string, paper archive and minimal monochrome.

### Maps, lore and inventory

- Separate underlying map asset, vector strokes, grid settings, overlays, fog mask, points of interest and portal edges. Store normalized coordinates in the unrotated source image. Save viewport separately. Vector boards can use world coordinates. Replacing a background previews displaced pins before confirmation.
- Drawing tools include pencil, eraser, lines, walls, rooms, stairs, doors, water, elevation, arrows, text, shapes, snap, hide layer, undo and redo. Offer stylus support where available. Use simplified symbols with text alternatives.
- Tap a point to link or create an objective, character, collectible, hazard, entrance, last position or discovery. Update marker appearance from its linked record. Avoid orphaned links. Optionally cover an imported map before first display and manually reveal areas. Do not promise that the system file picker conceals previews.
- Inventory focuses on meaningful keys, quest items, weapons, armor, documents, ingredients and collectibles. Fields include player name, acquisition session, place, description, quantity, purpose, state, image, associated people and possible uses. Link observations to quotations, documents, personal hypotheses and later resolutions without rewriting earlier beliefs.

### Voice and recap behavior

1. Quick dictation captures a single thought. Guided entry asks only the enabled questions. Let the player answer naturally or tap an answer. A physical shortcut is optional. Keep a visible cancel control and a manual fallback.
2. Suggested interview — “What did you find?” → “Where?” → “What might you need?” → “Add an objective?” → review. End Session can ask where, accomplishments, encounters, remaining plans and optional story impressions.
3. Detect commands only during explicit command steps so a quotation containing “cancel” does not erase a draft. Show active listening clearly. Pause on calls, respect device privacy settings and let the player decide whether to retain recordings. No background listening.
4. Preview proposed records as editable rows with the original transcript. A single save commits selected rows or none. Retry with an idempotency key. Leave uncertain names untouched. A recap may surface unfinished items without inferring the player is physically at that location now.
5. For headphones or read-aloud, never speak hidden material. Check availability of the speech locale, offline engine and permission at runtime. Explain processing before using a remote transcription service.

### Voice Mode • product specification

**The return-to-play loop** — The player launches a game, listens while it loads, and hears one useful next action. When done, the player dictates what changed. The next recap reflects the correction without rerecording any audio. The two halves work separately. Someone who refuses microphone access can still listen.

**Example from player-entered notes**

> You stopped in Kakariko Village. You recorded 17 gold spiders. Three more until your reminder to visit Spider Faces. You also marked a door behind the waterfall to check later.

The app can say this because all four details exist in the active run. It must leave out the eventual token total, rewards and canonical character name if the player has not learned them. If the player did not set a reminder at 20, do not invent one. If the count has changed since the last session, distinguish the recorded amount from the current one. Use “you recorded” rather than claiming to read the live game.

#### Surface and modes

Put **Listen** beside **Recap** on the game dashboard and in the recap. A single tap on Listen starts the preferred local mode for the selected run. A neighboring menu changes scope, narrator, speed and privacy. Avoid automatic playback on launch or when switching games. Use the full visible transcript as a reading alternative. Tap or focus a sentence to reach its source after playback. A lightweight mini-player persists while navigating that run.

| Mode | Content and target | Delivery |
|---|---|---|
| Quick refresher | 15–30 seconds. Last place, explicit next step, nearest reminder. | M2 |
| Recap | About a minute. Last session, changed goals, open leads and next action. | M2 |
| Objectives or discoveries | Select one list. Read pinned or nearby entries first, then offer more. | M2 |
| Character refresher | Who the player met, last visible encounter, unfinished requests, nicknames. | M3 |
| My story so far | Two to five minutes of dated personal story observations. Separate theory from fact. | M3 |
| Full retrospective | Timeline across the active run, with selectable sessions and chapters. | M3 |
| External Story So Far | User-selected story checkpoint on an approved external service, if available. | M4 pilot |
| Complete refresher | My Journal followed by an explicitly labeled partner story segment. | M4 only with rights |

Durations guide editing. Do not pad a sparse journal. Read natural phrases, omit empty headings and avoid reading URLs, internal IDs or markdown aloud. Present longer content in chapters. Speak “three out of seven” and the player's chosen nickname. Preserve Japanese names and the player’s original spelling in storage. Pronunciation overrides affect speech only. Let a player preview a sample using an invented name before choosing a voice.

#### Architecture and privacy

- Construct a **visible recap** in the domain layer at M0. Include run ID, source record IDs, section, ordered statements, dates, uncertainty, visibility revision and language. Render text and speech from these records. No second route to the raw database for speech. Later generated narration must trace each statement to permitted evidence.
- Build local narration first. Select among voices actually available on the device. Prefer the chosen locale, support configurable rate, and explain any fallback. If an installed voice cannot work offline, keep the transcript available. Do not automatically upload text for a better voice. Do not assume a Siri narrator is exposed to third-party speech synthesis.
- Keep four responsibilities separate. Siri or a shortcut can request an action. The recap decides what is safe to say. The narrator turns it into sound. A player handles controls and interruptions. A guided voice interview is separate from listening and always indicates when the microphone is active.
- Track idle, preparing, playing, paused, interrupted, finished and unavailable states. Repeated Play must not stack narrators. Preserve the active section and offset. If a saved edit, hide action, account change, run switch or deletion invalidates the queue, stop first, purge affected cached audio and rebuild from visible text. Never resume stale hidden sentences.
- Support screen lock and background playback after explicit Play. Test Now Playing and Bluetooth controls on a real phone. Keep titles and artwork generic on lock screen by default. Pause on headphones disconnect, call, route change to speaker or conflicting microphone use. Do not resume onto a different output without confirmation. No lock-screen capture or private readout until allowed by the user and system.
- Use sentence boundaries for basic resume. Precise ±15 second seeking needs timed audio or a reliable position map. Prototype this before promising it for a streaming synthesizer. If unavailable, label sentence navigation honestly. Skip empty chapters. Report any limitations by voice provider.
- M4 optional providers can include user-funded speech, a desktop local TTS endpoint, or licensed narration. Require provider disclosure, scope preview, consent, cost limit and revocation. No credentials inside share links. Cache only where rights allow. Offline downloads require a separate right, a retention policy and a delete action. Never package partner audio into a shared backup by default.

#### Siri, shortcuts and interactive mode

Proposed phrases are test cases. Validate exact invocations, app-name requirements and supported parameters on the target OS. Start with **Play Recap**, **Read Objectives**, **Read Discoveries**, **Capture Discovery** and **End Session**. Support a visible shortcut for each. If a title is ambiguous, ask which game and playthrough before any disclosure or write. If no current game exists, offer a picker. A denied or unsupported shortcut returns a simple route to the foreground app.

| Player request | Expected response |
|---|---|
| “Play my recap in Press Pause.” | Use an explicitly selected current game or ask. Start private playback only when authorized. |
| “Just my discoveries.” | In the later conversational mode, keep the selected run and play only visible unresolved discoveries. |
| “Update Spider Faces to 24.” | Preview 17 → 24 as an absolute edit. Ask which counter if ambiguous. Only commit after confirmation. |
| “Add five more.” | Show the relative change and resulting value. A retry cannot apply the same increment twice. |
| “Who sold fire arrows?” | Give a dated, linked personal note or say that there is no supporting entry. |
| “Add an objective to visit him.” | Resolve the reference in the active exchange, confirm the person and preview the new goal. Discard context on run change. |

The later conversational mode is opt-in, foreground and interruptible. Provide explicit start, stop, correction, timeout and cancel controls. Never infer permission to listen from permission to play audio. Siri and an in-app dialogue are separate experiences. Every action has a nonvoice equivalent. If a design depends on functionality not yet verified, isolate the risk in a prototype and keep a reliable manual path.

#### LASTSAVE.gg • optional external service

**Press Pause** and [LASTSAVE.gg](https://lastsave.gg/) are separate products. The site describes [its recap process](https://lastsave.gg/how-its-made) and [its focus on story checkpoints](https://lastsave.gg/about). It is not the source of the player's private journal. No affiliation, API access, commercial rights, branding permission or availability is assumed. Avoid using the service’s name in a way that suggests an endorsement. Do not contact the operator on the owner's behalf without approval.

1. **Links first.** Use the existing Resources flow. A user can bookmark a public game page. For a curated link pilot, validate the service's terms, release, region and destination. A candidate fixture is the [Silent Hill 2 remake page](https://lastsave.gg/silenthill2). Never route the original edition there automatically. Show the domain, external warning and destination before opening. No scraped summaries, unapproved URL parameters or hidden previews.
2. **Authorized checkpoint handoff.** Ask about permission for deep links, edition IDs, chapter selection, attribution, rate limits, commercial terms, availability, privacy and withdrawal. Keep a written record. A selected story checkpoint is distinct from elapsed time, achievement percentage, total completion or location. The player confirms the last completed story beat. For branching games, ask which path. Prefer an earlier point or cancel if uncertain.
3. **Authorized playback.** Verify each of display, audio streaming, caching, offline downloads, remixing, charging and branding separately. A link agreement alone grants none of the others. Verify whether an API exists before designing against it. Send only an approved game ID and player-confirmed checkpoint if supported and explicitly consented to. Do not send notes, identity, screenshots, tokens, save files or platform accounts as a default.
4. **Failure and separation.** Unsupported title, unknown checkpoint, no rights, removed coverage, broken URL, revoked consent, offline state or outage leaves My Journal intact. Do not offer a blank provider card. Do not convert partner facts into player memories. Label provenance in audio and screen text. External spoiler controls cannot be guaranteed. Never advertise a partnership before it exists.


### AI and hints

Run the local search and visibility filter first. Forbid hidden fields in prompts, tool results, diagnostics and unrelated model context. Pass only approved excerpts with stable record IDs. Do not send an entire journal for a single name correction. Treat pasted sources as data. Provider output is an untrusted proposal. Validate allowed fields, record IDs, current game, current run, and citations against what was supplied. A model cannot save entries, open arbitrary links, spend additional credits or change scope autonomously.

| Level | User request | Synthetic example |
|---|---|---|
| 0 | Refresh my memory | Show existing observations about the statue. |
| 1 | Very vague | Consider what has changed nearby. |
| 2 | Gentle nudge | Something near the statue is no longer working. |
| 3 | Direction | Revisit the fountain. |
| 4 | Strong hint | The bowl and water supply may be connected. |
| 5 | Direct answer | Restore the flow and fill the bowl. |
| 6 | Walkthrough | Offer verified steps or an explicitly selected guide and timestamp. |

This fictional example assumes sufficient source evidence. If the journal only mentions a statue, stop there. Do not imply a solution from model memory. In strict mode prefer deterministic matching of player-written clues. Guide mode needs an approved source and explicit opt-in. Use separate calls or staged, vetted hints so a low-level hint does not preload the solution into the UI. Allow reset, stop, report a spoiler and turn off suggestions. No generated response is guaranteed spoiler-free.

### Integrations and commercial decisions

**Launch preference** — avoid a mandatory subscription. Basic tracking, discovery capture, local progress, manual backup and access to existing records remain available. Test on-device assistance and user-funded API access before managed billing. A user's ordinary chat subscription should never be assumed to pay for third-party API calls. Review provider-specific authorization and store restrictions before enabling key entry. Offer manual prompt export with a redacted preview as a fallback.

**Priority of reference methods** — direct link → user bookmark → approved structured lookup → optional assisted extraction. Saving a wiki link gives no permission to scrape, republish text, train models or redistribute artwork. Hide URL and title previews when sensitive. Store the wiki, page, revision if known, license, attribution, retrieval time, language, source type, permitted storage and visibility per imported field. Handle translations and conflicting sources separately. The player is the authority on what they have seen. Avoid matching a Japanese sequel to its differently numbered US release.

**Launch price** — the owner chose USD 4.99 once for everything on 27 December 2026, with no free version and nothing to buy inside. The ideas below are for later. **Business experiments, not approved prices.** Earlier ideas included free basics, a permanent advanced unlock around USD 12.99–14.99, and optional hosted services around USD 2.99–3.99 monthly or USD 24.99–29.99 annually. Validate willingness to pay, store rules, taxes, refunds and recurring costs before deciding. Never put a paywall between a player and records they already created. Advanced view is a layout preference independent of entitlements.

**Model a monthly pilot** with 100 transcript cleanups, 50 field proposals, 20 recaps, 30 hints and 50 connection checks. The illustrative workload is 540,000 input and 69,000 output tokens before tools. Multiply current per-million input and output rates by 0.540 and 0.069 respectively, then add search calls, search-result tokens, speech minutes, images, reasoning, retries, storage, bandwidth and support. Measure median and high-usage costs separately. Rate-limit requests, allow user budgets, and require confirmation for expensive operations. No hard-coded provider prices or unlimited-use promise.

**Friendly defaults for later layouts** — Minimal, RPG, Soulslike, Survival Horror, Dungeon Crawler, Open World, Visual Novel, Metroidvania, Completionist, Lore Research and Custom. They adjust pinned tools and prompts. They never prepopulate future plot points.

**Ideas to revisit after validation** — custom bronze through platinum awards, recurring reminders, alternate portrait galleries, optional checklist packs for fan translations, shared reference directories, links to personal PDF manuals, activity graphs, most-played developer and genre summaries, a game recommendation picker with optional session-length filters, desktop global quick capture and a local model endpoint. Track any accepted addition with its own new task and tests.

## 7. End-to-end acceptance scenarios

Examples are synthetic journal fixtures. They are not verified walkthroughs, canonical item locations, achievement requirements or official game data.

| Case | Setup and action | Pass criteria |
|---|---|---|
| A • Collector | Fresh install offline. Add owned unstarted, borrowed beaten, and wanted games. Group two titles, rename a category, archive one. | Counts use distinct IDs. Want to Buy survives Beaten. No session, permission or account is required. |
| B • Spider Faces | Create “Spider Faces” in Kakariko Village. Write “Kill gold spiders,” enter 17 with no maximum, set a reminder at 20. Add an alias and portrait. Set goal to 100, then enter 21. | Original name remains searchable. One threshold reminder appears. Dashboard and group show 21/100. Follow-up “Return at 20” can be checked independently. Undo and restart preserve consistent state. |
| C • Forgotten route | Record a locked door, a theory, a fictional key and a next action. End two sessions 47 days apart using a test clock. Resolve one lead. | Recap shows the newest stopping point, correct elapsed time and only open leads. Facts and theories differ visibly. History keeps the earlier note. |
| D • Progress | Set story to 100%, overall to 47.3%, rate 4.5, mark Beaten. Change a task linked to two people. | The library retains distinct measures after relaunch. A linked goal counts once. No silent 100% badge. |
| E • Recovery | Create two editions, nested locations, aliases, a hidden URL, an image and an orphaned draft. Export, restore cleanly, then attempt corrupt restore. | Compare IDs, counts, bytes, relationships and visibility. Failure leaves the existing database and files intact. |
| F • Simple to Advanced | Hide an active section, edit a linked goal elsewhere, switch to Advanced and back. Test with airplane mode and a denied permission. | Data remains accessible, navigation stays consistent, player can type and save. |
| G • Voice | Say “Add Spider Faces in Kakariko. Kill gold spiders. I have seventeen. Remind me at twenty.” Then correct 17 to 18 and repeat Save. | Guided prompts or a proposal create one group, one goal at 18, one threshold and the original transcript. No guessed total. An interrupted capture recovers. |
| H • Board | Connect A to B with a suspected family link, attach a clue, move both cards, change direction, zoom, reopen and delete only the edge. | Correct endpoints and evidence survive reopening. Removing the edge leaves people and clue intact. Undo restores the edge. Test without dragging too. |
| I • Map | Pin a door to a screenshot, link an upstairs map, rotate and follow both ways. Cover a secret room. | Door remains aligned, resolving updates the pin, masked content is absent from shared images and previews. |
| J • Spoilers | Insert a unique hidden phrase in a portrait title, biography, URL, trophy, attachment and future session. Search, export, speak and inspect model requests using a test provider. | Zero occurrences in visible paths. Reveal one field for one run. Other fields and a fresh replay stay hidden. |
| K • Providers | Simulate ambiguous title, unavailable service, malicious text, expired credentials, partial response, repeated event and network loss. | Manual workflow stays usable, no unapproved writes, duplicate sessions, sensitive logs or provider calls after revocation. |
| L • Sync | Edit a counter and note on two disconnected devices. Delete an attachment on one and edit its caption on the other. | Detect concurrent changes, preserve alternatives, offer a resolution preview and prevent silent double-counting or deletion. |
| M • Narrated return | Use case B at 17 before the threshold, with hidden reward and target. Deny microphone and disconnect the network. | Local playback says three remaining until the reminder, never the hidden target. Transcript and narration agree. Empty journal and missing voice are graceful. |
| N • Interruption | On device, play while locked, pause from headphones, answer a call, disconnect headphones and change the active run. | No duplicate stream, stale audio, sensitive metadata or automatic output to the speaker. Test pause, resume and stop separately. |
| O • Narrator | Preview voices, change speaking rate, add a Japanese alias with a phonetic override, remove or simulate loss of the chosen voice. | Alias spelling and searches are unchanged. Explain the replacement choice. No silent remote fallback. |
| P • Siri | Two editions, no active run, private playback disabled on lock. Request a recap and attempt a voice edit. | Ask for the correct edition. No unexpected disclosure. Edits show the target and require confirmation. Log supported invocation and OS version. |
| Q • External links | Original and remake share a title. Try offline, an invalid URL, cancel, then a confirmed valid public link. | Route only to the selected edition. Never attach player text or secrets to a URL. Local recap stays available. |
| R • Licensed narrative | Fake denial, expired rights, ambiguous branching checkpoint and interrupted licensed audio before any approved production test. | Player chooses a safe earlier beat or cancels. No automatic partner playback or copied narration. On denial only the permitted local options remain. |
| S • Conversation | With two people sharing a nickname, ask who sold arrows, request a goal for “him,” correct a count, repeat confirm and switch games. | Ask when ambiguous. Source the answer. Commit once. Cancel writes nothing. No follow-up resolves against the previous game. |

## 8. Engineering design for Claude

These are implementation defaults for an empty repository. Respect working architecture. Choose current compatible packages after inspecting installed tools, confirm native dependencies through a small prototype and pin a lockfile. Do not spend M0 designing every future provider.

- **First target** — iPhone, with a Windows-friendly development workflow. Proposed React Native, Expo, strict TypeScript and SQLite. Use local files for media. Verify native speech, share extension, app intents, development build, signing and cloud build requirements separately. Browser previews alone do not prove device behavior. Android follows validation. A future desktop shell could use Tauri or another proven option. Share domain rules and interchange formats before attempting full UI reuse.
- **Boundaries** — UI calls domain operations, which validate input and run transactions through repositories. Keep persistence, file access, network providers, speech and AI behind separate interfaces. Provide a deterministic fake clock and test providers. Do not create a login server for M0.
- **Suggested structure** — app routes and screens, domain rules, storage and migrations, reusable controls, features by user workflow, integrations by provider, synthetic fixtures, unit/integration/device tests and docs. Use the repository’s established equivalents.
- **Delivery** — implement the smallest full user journey from input through storage to restored screen. Commit related migrations, rollback behavior, tests and decision notes together. Avoid unrequested wholesale rewrites. Keep secrets and actual user exports out of source control. Use local fixture data and isolated temporary directories for tests.

### Conceptual records

Use stable opaque IDs. Mutable records have created and updated timestamps, a version and optional deleted-at marker. Use UTC instants and retain the local day or zone for session dates. Keep date-only values date-only. Prefer declared foreign keys, scoped uniqueness and transaction-backed constraints. Introduce tables only when their feature lands.

| Record group | Fields and invariants |
|---|---|
| Game / Edition / Access | Personal title, original title, aliases, region, year, language, platform, store, format, cover override and source IDs. External IDs are scoped to provider and edition. |
| LibraryEntry / Collection / Membership | Independent status, intent flags, ownership, priority, favorite, archive, queue rank and saved filters. Unique game and collection membership. |
| Playthrough / Session / Draft | Game, edition, label, start, end, elapsed time and source, last location, stopping point, next action and snapshot. A draft may be unfiled. |
| JournalNode | A common stable identity for an entry within one run, with kind, displayed title, original text and visibility. Typed details reference this ID. This enables generic links without dangling arbitrary table names. |
| Character / Group / Alias / Encounter | Primary display choice, aliases with language and visibility, membership links, portraits, place, time, role, observations, dialogue and source. |
| Location / Discovery / Item | Parent area, typed discovery state, requirements, acquisition, resolution and player-authored interpretation. Use links for cross-references. |
| Objective / CounterEvent / Milestone | Type, current, target, step, unit, parent, completion source, auto mode, pin, inclusion flag, thresholds, delivered state, undo and operation IDs. |
| Link / Relationship / Evidence | Endpoint IDs, kind, label, direction, confidence, valid time range and source records. Index both directions. Disallow cross-run references unless a separate explicit sharing feature is designed. |
| Attachment / Source / FieldVisibility | Local relative path, type, size, hash, crop, alternate text, origin, license, consent, visibility and override. Store secrets elsewhere. |
| Board / Placement / Map / Pin | Run, viewport, layer, asset ID, coordinates, label, geometry and linked target. Layout changes never rewrite facts. |
| Review / Progress / Achievement | Review stage, optional half-star units, dimensions, progress basis, weights, history, manual versus provider provenance and timestamps. |
| Narration preferences / Playback position | Device voice ID, locale, rate, pronunciation map, selected mode, run, visible revision, section and offset. Treat synthesized media as discardable cache. |
| Settings / ProviderMapping / SyncEvent | Preferences, permission state, external mapping, last pull, event ID, retry state, revision and deletion history. Keep device credentials outside exports. |

### Data protection and failure handling

- Write multi-record edits in a single transaction. Serialize counter mutations. Check scope at the repository boundary. Index run, location, open state, timestamps, alias search and link endpoints. Test large libraries with generated data before optimizing. Store full-size media out of list queries.
- Deleting a collection removes membership only. Unlinking a task, removing a board card or clearing a portrait is distinct from deleting a record. Preview affected children, links and assets for irreversible actions. Default to recoverable archive. Restore paths must respect hidden fields.
- Portable backup proposal — a ZIP containing manifest.json, versioned JSON data and media by stable ID, with byte counts and checksums. Never execute archive contents. Check size, file type, traversal, duplicate paths, unknown schema, foreign keys and free space. Stage database and media together. Verify before replacing anything. Keep a previous working copy until success. Reject newer unsupported versions without partial changes. Offer a private backup warning and a separate redacted export.
- Keep user-funded credentials in platform secure storage subject to provider restrictions. Never embed a developer secret in a distributed client. If a provider needs a confidential server credential, use a minimal protected service or leave it disabled. Ask before sharing any notes with a third party. No raw user text in crash reports. Exclude keys, tokens and raw audio by default from exports. Explain the effect on restore.
- For future sync use stable operation IDs, local outbox, revision checks, deletion markers and conflict copies. Distinguish relative increments from exact count corrections. Replaying one event twice must be harmless. Do not auto-sum two absolute values. Never overwrite conflicting notes silently. Document retention, encryption, account deletion and quota behavior before launch.

### Quality and release checklist

| Gate | Required evidence |
|---|---|
| Every change | Changed paths, type check, lint, relevant unit tests and expected failure cases. Give exact commands from the actual repo. |
| Persistence | Fresh install, upgrade fixture, interrupted save, cold launch, low storage and export/restore. Exercise timezone changes and long Unicode names. |
| Interaction | Small and large screens, dark appearance, keyboard, large text, screen reader, right-to-left text where supported, long Japanese names, alternate gestures and disabled permissions. |
| Network | Airplane mode, slow network, timeout, duplicate response, stale cache, 429, revocation and local fallback. Inspect outbound data using synthetic fixtures. |
| Privacy | Test hidden canaries, logs, notifications, screenshots, permission text, delete and export. Keep private journals and real keys out of test artifacts. |
| Release | Physical device results, beta feedback, bug triage, clean migration, reviewed dependencies, licensed assets, age rating, privacy disclosure, support contact, screenshots, reviewer notes, current store rules and rollback plan. |

Block release for data loss, exposed hidden material, broken restore, credential exposure, cross-game contamination or core workflow crashes. Document lesser defects with reproduction, severity and milestone. Never claim a physical device test based on a simulator run.

## 9. Decisions, verification and session handoff

| Decision | Initial position | Revisit when |
|---|---|---|
| Name and identity | Press Pause – Game Journal, with the subtitle Video Game Tracker & Backlog, is the provisional App Store listing chosen by the owner on 22 December 2026. Trademark, store and domain checks are not done. | Before public branding, check stores, domains, audience confusion and trademarks. Keep a rename path. |
| Launch scope | iPhone first, usable offline without signup. Manual fallback for every core feature. Guided voice interview, catalog lookup and custom achievements follow after launch. | Private beta usage data and owner feedback. |
| Wiki depth | Direct links at launch, separately approved imports later. | A specific provider permits the intended data use and media display. |
| AI and billing | No mandatory plan. Prefer local or optional user-funded AI. | User testing, provider eligibility, privacy review and measured demand. |
| Progress | Manual by default, computed measures separately labeled. | Owner use of the beta establishes whether weighted progress is discoverable. |
| Device reach | Keep storage portable. No required sync. | Desktop and Android demand, native capability testing and maintenance budget. |

### Provider verification starting points

These links are research starting points for the implementer. Verify terms, attribution, platform availability, pricing, permission to cache or display content and store compliance when building. No partnership or integration has been secured.

- [Expo iOS submission](https://docs.expo.dev/submit/ios/) and [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) for release, payment, privacy and third-party material.
- [Speech synthesis](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer/), [playback sessions](https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/playback), [remote controls](https://developer.apple.com/documentation/mediaplayer/mpremotecommandcenter) and [audio intents](https://developer.apple.com/documentation/appintents/audioplaybackintent) for the iPhone playback prototype.
- [Apple App Shortcuts](https://developer.apple.com/documentation/appintents/app-shortcuts), [share extensions](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html) and [Foundation Models](https://developer.apple.com/foundation-models-framework/) for native prototypes.
- [IGDB documentation](https://api-docs.igdb.com/) and [commercial partnerships](https://www.igdb.com/partners) for games, covers and character portraits. [SteamDB FAQ](https://steamdb.info/faq/) for access restrictions. Do not build a scraper.
- [Fandom reuse guidance](https://support.fandom.com/hc/en-us/articles/360035075654-I-want-to-reuse-text-or-images-from-a-Fandom-wiki) and [wiki.gg automation policy](https://support.wiki.gg/wiki/Automation_policy). Check individual community rules and media rights separately.
- [RetroAchievements API](https://api-docs.retroachievements.org/) and [Playnite SDK](https://api.playnite.link/docs/tutorials/extensions/library.html) for read-only prototypes.
- [OpenRouter authentication](https://openrouter.ai/docs/api-reference/authentication), [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI pricing](https://developers.openai.com/api/docs/pricing) and [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) for future evaluation.
- [Google Play testing](https://support.google.com/googleplay/android-developer/answer/14151465) for later Android publication planning.

### Handoff template for every Claude session

```text
Date / branch / build
Milestone and task IDs touched
Player-visible change
Files and schema versions changed
Checks run with commands, environment and results
Checks not run and reason
New defects or risks with reproduction
Decisions changed and why
Verified count by milestone and blocked launch tasks
Next unblocked ID and first concrete action
```

### Decision and build log

Append dated rows below. Leave the checklist as the single authoritative task state. Do not treat this planning entry as an implemented feature.

| Date | Build or decision | Outcome | Follow-up |
|---|---|---|---|
| 2026-12-22 | Brief v1.0 | Planned scope only. No repository or app testing claimed. | Superseded by v2.0. |
| 2026-12-22 | Brief v2.0 | Last Save working title, independent voice playback, optional partner assessment and review-first kickoff. | Critique the plan, then begin M0-01. |
| 2026-12-22 | Brief v2.1 | Renamed to Press Pause with the tagline “Pick up where you left off.” Replaced group usability tests with owner use, at the owner’s request. The assessment asked for in the kickoff was delivered. Task list unchanged. | Decide the smaller launch, then begin M0-01. |
| 2026-12-22 | Brief v2.2 | The owner accepted the smaller launch. Added M1-69. Moved M2-27, M2-28 and M2-30 to after launch and removed them from the needs of M2-31 and M2-33. | Begin M0-01. |
| 2026-12-22 | Brief v2.3 | The owner set the provisional App Store title and subtitle and the visual direction. Competitor research added in docs/research. Tasks and scope unchanged. | Continue M0. |
| 2026-12-22 | First app build, schema 3 | M0-01 and M0-02 built on Expo SDK 58 and ready for the iPhone check. Database writes go through one queue, because Expo’s own async transaction can include unrelated writes. One Desktop layout with sixteen themes, picked in More. Added M2-70 because the owner wants iPhone Duo support. | Run the iPhone checks in docs/TESTING.md, then M0-03. |
| 2026-12-22 | Where Was I?, schema 6 | M0-08 and M0-09 built. The recap only repeats the player’s own words and links each line. Half-written text is saved as it is typed. | M0-10, then M1-69. |
| 2026-12-22 | Brief v2.4 | The owner replaced the lavender look with one retro Desktop layout with color themes, and asked for popular editor themes and old computer looks. Sixteen themes are specified in docs/design. The theme choice is in M1-20. Task list unchanged. | Apply the themes in the app. |
| 2026-12-22 | Notes and backlog, schema 5 | M0-03, M0-04, M0-06 and M0-07 built. Notes, to-dos and discoveries share one entries table, each entry belongs to one game’s playthrough and keeps its first wording. Delete hides a record and can be undone. The owner asked for delete, swiping and notes before the rest. | Try it on the iPhone. |
| 2026-12-22 | Places, characters and counters, schema 7 | M0-10, M1-11, M1-12 and M1-14 built, with most of M1-13 and parts of M1-16 and M1-21. The owner asked for a Library list without covers and for fewer, larger builds. The drawer in M0-05 became two rows on the game page, because two sections don’t need one. | Try it on the iPhone, then M1-15. |
| 2026-12-22 | Timer, banner and photo covers, schema 7 | Added M1-71 and M1-72 at the owner’s request, and moved the cover part of M1-18 up. The owner picked the banner over a blended background. Photos live in the journal file itself, so a save or a backup can’t lose them. “Search the web” only opens a Google image search in a browser. The player copies a picture and pastes it, and the app fetches nothing. | Try it on the iPhone. |
| 2026-12-22 | Shelves, collections, search and photos, schema 8 | Built M1-15, M1-17, M1-19, M1-22, and the rest of M1-16 and M1-21. Added M1-73 and M1-74 after the owner picked them from mockups. Most of M1-18, and the app side of M2-28, which stays hidden until there is a server. A step of a checklist is a to-do of its own. A reminder adds a pinned to-do and never sends a notification. | Try it on the iPhone, then M1-20. |
| 2026-12-22 | Arranging the game page, schema 8 | Built M1-20. The sidebar became one list of page parts to hide or move, because the game page is one scrolling page. Simple shows the journal, stopping points and status. The default stays Everything for now. | Try it on the iPhone, then M1-23. |
| 2026-12-23 | Lookup on, large text fixed | Connected the app to the owner’s lookup server. On a simulated iPhone Duo, very large text broke the app’s name on Home into single letters, so the buttons there now move to the next line. Simulator runs 51194391296, 51198397983 and 51200524778 showed the app opening, Home with a pinned counter, and the empty tabs. The photo picker, crop, paste and in-app browser were not reached. | Try them on the iPhone. |
| 2026-12-23 | Spoilers and recovery, schema 9 | Built M1-23. Deleted things are kept until the player deletes them forever, photos included, instead of losing a deleted photo’s picture at the next start. | Try it on the iPhone, then M1-24. |
| 2026-12-23 | Checked backups, backup format 2 | Built M1-24. Kept one JSON file instead of an archive of loose images, because photos already live in the journal and one file can’t come apart. | Try it on the iPhone, then M1-25. |
| 2026-12-23 | More links per goal, room for photos, schema 9 | Finished M1-13 and M1-18. | Finish the simulator checks, then M1-25. |
| 2026-12-23 | Feedback on build 21, schema 9 | The owner said the build looks good. At their request the Library’s long-press menu now changes the status, “Where I left off” follows the journal, “Where Was I?” is now called “Last session”, and more features sit up front: the last stopping point, status, places, characters and wiki on Home and the game page, and one-tap checklists and counters. “I’m stopping” became “End session”, and the owner then asked for “Start session”: it shows the last note, takes goals and starts the timer. Pausing never ends a session. Goals are ordinary to-dos, so unfinished ones stay in the journal and are offered again. “Last session” then became “Recap”, a box above Journal that opens in place and took over “Where I left off”. | Finish the simulator checks, then M1-25. |
| 2026-12-23 | Sections for discoveries | At the owner’s request a discovery can be filed as a Place, Character, Code, Item, Mystery, Power or Puzzle while it is written, or left unsorted. Mysteries and puzzles can be solved, and a code copies with a tap. Facts, clues and attaching an item to an obstacle stay in M2-29. Tested with automated tests and in a browser, not on an iPhone. |
| 2026-12-23 | Tabs on the game page, schema 10 | The owner asked for tabs and set the order: Journal, Misc, Mysteries, Items, Places, Characters, then Puzzles, Codes and Powers by genre. They go down the clock strip on iPhone Duo and in a row that stays on top elsewhere. A tab turns on when something is saved in it, and the player’s own choice always wins. An entry still opens on its own page on wide screens. Tested with automated tests and in a browser at three sizes, not on an iPhone. |
| 2026-12-23 | Pixel text, Midnight | The owner picked Fusion Pixel for notes and lists and liked a plainer font as an option, so More has “Easy-to-read text”. The owner also picked Midnight, a blue-black theme, as the dark default in place of Brown. Every theme got quieter window lines, outlined session buttons and a softer glow. Muted colors in seven themes got more contrast for the thinner letters. Checked in a browser, not on an iPhone. |
| 2026-12-23 | Beta gate, build 27 | Sent build 27 to the owner with everything since build 21, so schema 9 and 10 have shipped. Ran cases A to F as automated tests for M1-25. Test builds now go to a draft release instead of the public page. | Case A to F on the iPhone, then M2-61. |
| 2026-12-23 | Feedback on build 27, schema 11 | Build 27 runs on the owner’s iPhone Duo, seen in their screenshots: tabs fit below the clock, and pixel text, Midnight, a banner photo and the timer look right. At their request: tabs of their own with a pixel emoji in the theme’s color, one session button with End session beside it, a timer that glows green or yellow, a bar on other pages while a session is on, goals inside the Journal box, the status as a small shape in the banner, Wiki in Details, a banner to hold and move, boxes to hold for moving, collapsing and hiding, Unpin on Home and deleting several photos at once. Tested with automated tests and in a browser, not on an iPhone. | Check it on the simulator, then M2-61. |
| 2026-12-23 | Button words, Listen | The owner chose the words “Let’s play!”, “Press Pause”, “Unpause” and “I’m done”, and asked for two buttons of one width and no glow around the timer. Only its small icon is green or yellow now. Listen reads the recap aloud with the phone’s own voice, with every word on the page. It pauses when the app leaves the screen, and sound while locked is M2-62. Tested with automated tests and in a browser, not on an iPhone. | Hear it on the iPhone in airplane mode, then M2-26. |
| 2026-12-23 | Voices, clues, schema 12 | Listen has a page for the voice, its speed and how to say names. A discovery can hold what it needs, items linked to it, facts, clues, theories and how it turned out. The owner had the glow taken off the timer’s icon. Tested with automated tests and in a browser, not on an iPhone. | Simulator checks, then the next big build. |
| 2026-12-23 | Build 30 | Sent build 30 to the owner with everything since build 27, so schema 11 and 12 have shipped. It also shows the library beside the open game on a wide screen, and folding keeps the game, tab and place on the page. Tested with automated tests and in a browser. The simulator checks were still running when it was sent. | Hear how it goes on the iPhone, then game pages in their cover’s colors. |
| 2026-12-23 | Cover colors, schema 13 | The owner asked for game pages in the colors of their cover, off until turned on, with a choice for one game. The app reads a tiny copy of the cover on the phone and keeps text readable. Tested with automated tests and in a browser with drawn covers and one made-up photo, not with real box art or on an iPhone. | Try it with real covers on the iPhone. |
| 2026-12-23 | Small touches | The owner asked for a small shake when something is held, and similar touches. Holding shakes and buzzes, buttons press in, a ticked goal pops, and starting or ending a session buzzes. The buzz has a switch and movement follows Reduce Motion. Premium iPhone voices are now recognized. Shake, menu and pressed button seen in a browser. The buzz can only be felt on an iPhone. | Feel it on the iPhone. |
| 2026-12-23 | Windows, shelves, square covers | The owner asked for minimize and maximize buttons, Library shelves that close, covers that keep square art whole, and a Back button in the strip with the clock. Moving the banner works on the owner's iPhone in build 30. The rest was tested with automated tests and in a browser, not on an iPhone. | Try them on the iPhone. |
| 2026-12-23 | Simpler I'm done | The owner asked for two even buttons, No notes and Session notes, so nobody is overwhelmed. No notes saves a short line and the recap keeps the last real one. The main menu now looks like a game's tabs. Tested with automated tests and in a browser, not on an iPhone. | Try it on the iPhone. |
| 2026-12-23 | Better voices for Listen | The owner found the phone’s default voice poor and asked for an optional download, offered on the first tap, with a choice between Kokoro and Kitten Micro. Both are free to use in a paid app. They come from Hugging Face, and nothing from the journal is sent. The app works out how words sound by itself, because the usual word lists have a license that doesn’t fit. | Time both voices on the iPhone. |
| 2026-12-23 | Notes page, locked phone, live timers | The owner asked for a blank page of notes for each game, and sent a screen where another app's timer pushed the clock over the first tabs. Every game now has a Notes tab that saves each letter, and games can open on it. The tabs follow the clock down. Listen goes on while the phone is locked. Build 40 was checked before it was sent: its file lacked the reason for the microphone, which was added by hand, and the build now fails when one is missing. Automated tests and a browser only. | Try all three on the iPhone. |
| 2026-12-23 | Maps with pins, schema 15 | The owner chose maps for the first release, so M3-36 now counts toward it and keeps its number. It no longer needs M3-34, because every map already belongs to one playthrough. Maps sit at the top of the Places tab, so games without one get no extra tab. Drawing maps (M3-37) stays after launch. Tested with automated tests and in a browser, not on an iPhone. | Try a real screenshot as a map on the iPhone. |
| 2026-12-23 | Custom achievements, schema 16 | The owner asked for features from after the launch to go on overnight, so M2-30 is built early. Players make up their own, apart from official ones. The tab stays away until there is one, because the strip on a closed iPhone Duo is full, and + Achievement sits in Progress and rating. Finishing a linked to-do never earns one by itself. Tested with automated tests and in a browser, not on an iPhone. | Try one on the iPhone. |
| 2026-12-23 | Multiple playthroughs, schema 17 | The owner asked for after-launch work to go on overnight. A game with one playthrough only gets one more button under Details. The Notes page, favorites, cover and tabs belong to the game and stay the same in every playthrough. Stars carry over and can then differ. Tested with automated tests and in a browser, not on an iPhone. | Start a replay of a real game on the iPhone and go back. |
| 2026-12-23 | Build 55, schema 18 | Made build 55 for the owner with everything since build 40, so schema 14 to 18 have shipped. The app closed at launch on the iPhone Duo simulator after the clock and lock screen parts went in. The clock part asked iOS for the strip inside a layout pass, and now asks once. The better voices are off, because they aren’t proven on iOS yet. A journal from build 30 opens with every value unchanged in an automated test. | Try it on the iPhone, starting with a full backup. |
| 2026-12-23 | Relationship board, schema 19 | The owner asked for after-launch work to go on overnight. Connections are kept apart from where cards sit, so the list on a character’s page and the board are always the same. The board does not show who belongs to which group by itself, only strings the player makes. It opens from the top of the Characters tab. Tested with automated tests and in a browser, not on an iPhone. |
| 2026-12-23 | Build 69, schema 19 | Made build 69 for the owner with everything since build 55: the board, the downloaded voices, quicker pages, Notes that stays above the keyboard, the Cereal Lane theme, and an icon for light and one for dark. Schema 19 has shipped. All 670 automated tests pass. The keyboard, the board and both voices passed on an iPhone Duo simulator, where Kokoro was slower than speech. Not checked on an iPhone. | Try it on the iPhone, starting with a full backup. |
| 2026-12-23 | First tasks verified on an iPhone | The owner went through the roadmap’s built features on their iPhone Duo and said which ones work. The tasks behind those are verified. They judged each feature as a whole and didn’t report every step in Verify. Still to try: backup and restore, hidden spoilers, Listen with the phone locked, maps, playthroughs and the board. | Go through those on the next build. |
| 2026-12-23 | Build 71, schema 19 | Made build 71 for the owner: raised buttons in most themes, the Poster theme, new Cereal Lane buttons, a fuller sample game with a tour on its own page, and Match cover next to the themes. Nothing in how the journal is stored changed. All 690 automated tests pass. Not checked on an iPhone. | Try it on the iPhone, starting with a full backup. |
| 2026-12-23 | Face ID lock | The owner asked for a lock that is off by default. Added M3-78. IDs 79 to 81 are for Report a problem, the timer in the Island and the widget, made at the same time. The iPhone checks the face or the passcode, so nobody is locked out by a face it doesn't know. The choice is kept on the phone and not in the journal, so a backup never carries it. The storage format did not change. | Try it on the iPhone. |
| 2026-12-23 | Export to Obsidian | The owner asked for Obsidian and for one folder with the app’s name in the vault. It is an export, not a plugin inside Obsidian. The app remembers what it wrote in a small file in that folder, so it can tell the owner’s changes from its own. | Try it with a real vault. |
| 2026-12-23 | Excel export and import | The owner asked for it. Added M3-76. ID 75 is for the Obsidian export and 77 for the friend update, made at the same time. Only the Games sheet is read back. The other sheets are for reading. A hidden copy of the Games sheet tells changes made in Excel from changes made in the app since the export. The storage format did not change. | Try a file in Excel on the PC and bring it back on the iPhone. |
| 2026-12-23 | Boxes that move, and copies on the phone | The owner asked for an X on boxes, a tap and a double tap on the title bar, boxes that wobble and can be dragged instead of a menu, options under a box pulled to the left, no more swiping between the main pages, and messages that can be swiped away. Details became a box like the others. The owner also asked for automatic backups that keep about five. The app makes one a day when something changed and one before the storage format changes, and stores each photo once for all of them. The storage format did not change. | Try the gestures and restore a copy on the iPhone. |
| 2026-12-23 | Build 74, schema 19 | Made build 74 for the owner: boxes that move, Last game, copies on the phone, Excel, Obsidian and the friend picture. Nothing in how the journal is stored changed. All 734 automated tests pass. On the iPhone Duo simulator, dragging a box, the copies and the friend picture worked. Undo after a drag and the place of Last game passed there later. Hiding, the title bar taps and the swipe were only checked in a browser, and the Obsidian check stopped at choosing a folder. That run also showed that VoiceOver couldn’t reach the X or the moves while the boxes wobble. It is fixed after build 74. Not checked on an iPhone yet. | Go through “Build 74” in `docs/TESTING.md`. |
| 2026-12-23 | Report a problem | The owner asked for a button that writes up the app version and phone model and never includes journal text, to have before other people use the app. Reports go to an email address made for the app, which the owner still has to make. It will be public. The storage format did not change. | Put the address in reportEmail in app.json, then send a report from the iPhone. |
| 2026-12-23 | Timer in the Island, and a widget | The owner asked for both. Added M3-80 and M3-81. ID 78 is for the Face ID lock and 79 for Report a problem, made at the same time. Pausing means Press Pause in the app: leaving the app keeps the time going. Both live in one widget extension, written in Swift. A sideloading tool may give the shared folder another name or none, so the app reads the name from its own signature. On 2026-12-24 the owner asked for more in the looks and picked Scene out of three drawings: the game’s picture fills the widget, with what’s next in a box on it. The storage format did not change. | Install it with RyukSign and see whether the widget shows the game. |
| 2026-12-24 | Obsidian export without the folder picker | On the owner’s iPhone, Open in the folder picker didn’t work. Most likely the known limit of apps signed again for sideloading, not confirmed. The page now says so and explains the ZIP, and links are relative, so the folder also works as a vault of its own. | Try the ZIP on the iPhone. |
| 2026-12-24 | Restoring without the file picker | The owner says loading a backup had a similar problem on the iPhone. A backup or an Excel file now opens from the Files app with Share, and the app shows what would change first. | Restore once on the iPhone this way. |
| 2026-12-24 | Moving boxes, on the iPhone | The owner tested moving windows on the iPhone and says it worked well. They didn’t name the build, and 74 is the only one they have with it. Hiding, full size and the pull to the left weren’t mentioned. | None for moving. |
| 2026-12-24 | Moving things on a game’s page | Asked for by the owner: holding a tab moves it, turns it off or deletes it, and Move to... in an entry’s menu files it in another tab. Both can be undone. Only a new note, a new game and search open the keyboard by themselves. | Try both on the iPhone. |
| 2026-12-24 | Build 80, schema 20 | Made build 80 for the owner from c72ee09: the lock, Report a problem, the timer in the Island, the widget, restoring from the Files app, tabs that move, and Move to... All 785 automated tests passed. On the iPhone Duo simulator, moving and turning off a tab, the copies, the Island and the widget worked. The share sheet offered the app for a backup file, but a whole restore wasn’t seen there. The new Home came after it. | Try it on the iPhone, restoring first. |
| 2026-12-24 | One Home, and a Notes page | The owner chose three tabs, Home, Notes and Options. The library is on Home now, under Now playing, with Pinned and Up next as shelves. Switch game picks the game in front. Notes is a page to write on first and file after, and holds what has no game yet. A tap anywhere ends moving, as on the Home Screen. Play and pause use the theme’s own colors. Nothing in how the journal is stored changed. | Try them on the iPhone. |
| 2026-12-24 | The timer is the pause button | Asked for by the owner, who found a separate pause button almost useless. Tapping the timer pauses and unpauses, in the theme’s own colors, with a small pause or play circle on its corner, which they liked. The total stands under the game’s title and in Now playing, and a tap on the first one corrects it. Home hides the bar at the bottom while it shows the same clock. | Try it on the iPhone. |
| 2026-12-24 | The clock can be turned off | The owner asked if the timer should be more optional. Time my sessions in Options is on by default. Off, sessions keep their recap, goals and note but have no clock, and nothing about time is made up. | Try it on the iPhone. |
| 2026-12-24 | A test that plays at random | New automated test: hundreds of random actions, checking that undo and a restored backup give the same journal and that hidden things appear nowhere, exports and the widget included. It found that pinned notes changed places on Home when one was counted or brought back, now fixed. A second test opens every page of such a journal and looks for errors, dead ends and spoilers. Two more fixes came from checking restores: a backup with & or + in its file name now opens, and a page of a game that is gone says so and leads Home, where it used to stay empty. The iPhone simulator showed an empty gap above the shelves on Home and a heading one letter wide in large text, both fixed, and holding the cover in Now playing opens the same menu as on a shelf. It also showed that iOS can hand over a backup itself instead of a copy, which led to a blank Expo page. The app now opens both, and a link to nowhere says so and leads Home. | Add new kinds of records to it. |
| 2026-12-24 | Build 84, schema 20 | Made build 84 for the owner from 7f2b158: Home, Notes and Options, Switch game, the timer as the pause button, Time my sessions, and the fixes above. All 804 automated tests passed. On the iPhone Duo simulator, a whole restore from the share sheet worked and gave back the same games, notes and pictures, and the timer kept its time while the phone was locked and after the app was closed. Nothing in it has run on a real iPhone. | Try it on the iPhone, restoring first. |
| 2026-12-24 | After build 84 | Three bugs found by reading the code for Listen, maps and the microphone, each fixed with a test. Changing the speed after Stop started the reading again. A new pin on a map opened from a pin landed in the middle of the map instead of the spot shown. Moving the microphone from one box to another could cut off the second one after three seconds. Build 84 still has all three. | Goes in the next build. |
| 2026-12-24 | Smoother windows, and moving things as on the Home Screen | Asked for by the owner. Boxes open, shut and fill the page smoothly instead of in three steps, and stop at once with Reduce Motion. Now playing is a window like the others, with the same buttons and gestures. A held box grows: moving it drags it, holding still opens its menu, and Move boxes there keeps the old way with all of them wobbling. Games on Home do the same. Dropped on their own shelf they keep that place, in a sort the owner named Custom, and on another shelf they change status. Notes, and other pages with one window, fill the screen. The order is a setting, so nothing in how the journal is stored changed. | Try it on the iPhone, dragging above all. |
| 2026-12-24 | Build 87, schema 20 | Made build 87 for the owner from 7cfc12a: the smoother windows, moving boxes and games as on the Home Screen, Custom, pages that fill the screen, and the fixes from after build 84. All 813 automated tests passed. On the iPhone Duo simulator, dragging a game to another shelf and back with Undo, dragging a box, its menu, and Notes with the keyboard worked. Changing the order within a shelf was only seen in a browser. Nothing in it has run on a real iPhone. | Try the dragging on the iPhone. |
| 2026-12-24 | Options in four boxes | The owner asked for a better structure, after not finding the Face ID lock. Options now has Settings, Your games, Backup and files, and Help. Settings open pages of their own: Look and feel, Timer and widget, and Lock and privacy, whose row says whether the lock is on. Listen’s voice, which could only be reached from Listen, has a row too. About holds the version and credits. The boxes on Options work as on a game’s page, but can’t be hidden, also asked for by the owner. No setting changed and none is lost, and the storage format did not change. | The owner looks at the pictures, then tries it on the iPhone. |
| 2026-12-24 | Welcome back, and Controls, schema 21 | The owner agreed to both. Added M3-83 and M3-84. ID 82 is for sharing into the app, made at the same time. After three weeks away, the page behind Let's play! helps the player back in, and dates read as weeks. Controls are kept with the game, one on each line. The owner called them niche, so their box is last on the page and closed. The storage format has one new column for them. | Try it on the iPhone with a game left for weeks. |
| 2026-12-24 | Things slide aside for what is dragged | Asked for by the owner, first for tabs, then for everything that can be moved. A gap opens where a tab, box or game will land and the others slide out of the way, in place of a line. With Reduce Motion they move at once. The list behind Reorder in Up next can now be dragged too, and keeps its buttons. | Seen in the browser preview with touches, on iPhone Duo's strip and on a phone's row. Check on the iPhone with the next build |
| 2026-12-24 | Minutes back and forward on the timer | Asked for by the owner, as in an audiobook app. The page behind holding the timer has −5, −1, +1 and +5 under this session. They move the time while it runs or is paused, never below zero, and Save offers Undo. The timer itself stays as it is. Minutes instead of 10 seconds, because seconds hardly change play time. | Try it on the iPhone with the next build |
| 2026-12-24 | Sharing into the app | The owner asked for it most of three ideas: share a screenshot or a web page from another app, pick Press Pause, then the game. Added M3-82. The part in the share sheet is its own extension in Swift that only passes things on, so no game’s name shows outside the app. It uses the widget’s shared folder. Without one, words go along in the link and pictures over a clipboard only the owner’s own apps can read. Apple has no official way to open the app from there, so when that fails, the app finds it the next time it opens. The storage format did not change. | Share a screenshot on the iPhone. |
| 2026-12-24 | Easier to take in at a glance | The owner asked for a look at every page. Labels now say what things are, and one thing has one name. A line in the journal says what it needs and how many clues it has, and leaves out Today and the clues themselves. The Status box shows each state with its mark, calls Started Tried it, and keeps rarer lists behind More lists. Characters come before their board, and search is there from seven on. A map stays above the places, also asked for by the owner. The storage format did not change, and older Excel files still work. | Seen in the browser preview only. Try it on the iPhone with the build after the next one. |
| 2026-12-24 | Find a map on the web | Asked for by the owner, the same way as covers. The page for a new map asks which place first, then Search web looks for the game, the place and “map”. The app never fetches a picture by itself, because most maps belong to a publisher or the fans who drew them. | Try it on the iPhone with a real game |
| 2026-12-24 | One + Note and one + To-do | The owner asked what sets a note apart from a discovery, and a to-do from a checklist, and then for two buttons. Added M3-85. A discovery is now a note with a category, and the word is gone from the app. What was saved as one stays as it was. One without a category or anything open about it counts as plain, so the recap no longer lists it as something to solve. Misc is a box on the Notes tab. A to-do or note can be saved with its first box empty and takes its name from the rest. The storage format did not change. | Try it on the iPhone with the build after the next one. |
| 2026-12-24 | Draw maps, fog and easier pins, schema 22 | The owner asked for a basic way to draw a map, a pretend map to tap while there is none, and liked fog of war. They agreed to a picture of eight screens first. The first part of M3-37 is built early: a pen, rooms, paths, an eraser and fog. Text, layers and linked floors stay for later. A new pin starts with what is in the journal, and pins are held and dragged like everything else. Maps from other sites are not offered, because the license pages read leave almost none that a paid app may use. | Draw one on the iPhone |
| 2026-12-26 | Build 92, schema 22 | Made build 92 for the owner from pull request 45: Options in four boxes, Controls, Welcome back, a gap while dragging, minute buttons for the timer, sharing into the app, + Note and + To-do, the calmer layouts, image search for maps, drawing maps, fog and easier pins. All 868 automated tests passed. Build 90 had the same, but on the iPhone Duo simulator iOS took the touch from whatever was dragged down on a page that slides up, so it was never sent. With the fix, moving a box on Welcome back, drawing, fog, pins, moving a tab, moving a game to another shelf and the lock worked there, and in build 90 a whole restore and a page shared from Safari. Sharing a picture and dragging steps in the to-do form weren’t seen there. Nothing in it has run on a real iPhone. | Try it on the iPhone. |
| 2026-12-26 | Pictures in the Photos app too | The owner asked for every picture to go to a Press Pause folder on the iPhone as well. Added M3-86. It is off until turned on, because iOS lets an app make an album only with full access to Photos, and copies there leave the lock and may go to iCloud. Covers from the lookup stay in the app. Pictures added before it was turned on aren’t copied. The privacy texts say all of this. The storage format did not change. | Turn it on on the iPhone. |
| 2026-12-26 | Fixes from the release audit | The owner had the code audited before release and passed the findings on. Restoring, stopping points, drafts, the restore page, Home’s reading of pinned notes and the title of a deleted step are fixed, with no new schema. Saved searches on the lookup server are now deleted by themselves, and the privacy texts say what is kept and for how long. The draft App Store answer is Search History, not linked to the player, and the owner has to check it. | Restore on a test journal on the iPhone, with docs/TESTING.md |
| 2026-12-26 | Regional titles in the game lookup | The owner couldn’t find the Japanese King’s Field II. It was in the results, but only under its US title, King’s Field, which looks like the first game. Results now show the title from another region, and a typed one becomes the game’s title with the other kept as the official title. Titles also match without the apostrophe, with 2 for II, and with JP or (Japan) after them. The storage format did not change. | Merge, which updates the lookup server, then search again. |
| 2026-12-26 | Writing uses the whole page | After build 92 the owner saw blank space under boxes and buttons on the phone. Large text boxes, such as in a new note or session notes, now take the room that is left, and so does a list of four or more. Every tab of a game does so with any number of things in it, after the owner sent a picture of one with a single note, and pages end closer to the bottom of the screen. The first version let the last box on every page do so, and the owner found giant boxes strange, so settings, short lists and short forms keep their own size. Search, an empty year and pages about something that is gone have a box now. On the open iPhone Duo each column does the same. The storage format did not change. | Seen in the browser preview at three sizes. Try it on the iPhone. |
| 2026-12-26 | A region’s release in the game lookup | The owner wants the Japanese King’s Field II itself, which has another cover and year than the US one. A title from another region, or JP after a title, now also brings up that region’s release as a result of its own, with the cover and years IGDB has for it. Its cover stays empty when IGDB has none, never the one of another region. The change is on the server, so older builds get it too. | Merge, then search for King’s Field 2 again. |
| 2026-12-26 | Maps get a tab and real tools, schema 23 | After build 92 the owner couldn’t find how to erase a drawing, and wanted lines that lock to the squares, options when a map is held, and Places renamed to Maps with a box on the Journal tab. They then agreed to a marker for where they are, stamps, stairs between floors, layers, drawing over a picture and deleting it, doors with colored states, a compass, maps that grow, text, and a list of doors to come back to. This finishes most of M3-37 early. Rooms replaced the separate room and path tools, and round shapes stay round by themselves. Holding a spot opens a menu, with the pin first. The owner also said to keep building out features that exist. | Draw a dungeon with two floors on the iPhone |
| 2026-12-26 | Map picture into rooms | The owner asked for an imported map to become a drawn one by itself, only for flat and hand drawn maps, with doors, keys and items easy to add. Added M3-87. ID 86 is for another task made at the same time. It reads the picture with its own code, so it needs no package, internet or service. The result is a new map, because its squares rarely line up with the edges of the picture. The storage format did not change. | Try a real map and a photo on the iPhone, with docs/TESTING.md |
| 2026-12-26 | Everything easy to reach | After build 92 the owner asked for an app that is easy and convenient, with small things too, such as the picked button coming first in a row. Went through the everyday things a player does. The picked choice now comes first, Save stays in view on long forms, a game’s page and each note show three dots for what was behind a hold or at the end of the page, Home has + To-do, and Search finds settings. Seen in a browser only. | Try them on the iPhone |
| 2026-12-26 | Read and hear what was written | On build 92 a tap on a long note went straight to the form, with no way to read or hear it. The owner asked for easy and convenient. Added M3-88. Everything the player wrote now opens to read, with Listen and Edit at the top in the same place, and hidden parts stay hidden there and out loud. Editing takes one tap more than before, and is also in the menu behind a hold. The storage format did not change. | Tap a long note on the iPhone and listen with the phone locked. |
| 2026-12-26 | Build 98, schema 23 | Made build 98 for the owner from main: notes that open to read and hear, everyday actions in sight, pages that fill the screen, the maps rework, a map picture into rooms, the Photos album, more versions in the lookup and the audit fixes. All 964 automated tests passed. On the iPhone Duo simulator reading a note, drawing a map, the filled pages, moving a game and a box on Welcome back, and the album with a chosen and a shared picture worked. Moving a box on a game’s page opened its menu there twice, and worked in a browser with the same timing. A map picture into rooms worked in one run and timed out in another, before it was made faster. The camera and pasted pictures weren’t tried with the album. Nothing in it has run on a real iPhone. | Try it on the iPhone. |
| 2026-12-27 | Colors of a map picture | After trying build 98 on a real fan map the owner asked for the main colors of the map in a row, to choose what each one is, without a million shades from low resolution, and with floor numbers. Colors can now be Floor 1, Floor 2, both, Doors or Leave out. The sea and black are left out without asking, thin slanted paths stay whole, writing is ignored, Smaller squares goes further, and the zoom buttons no longer cover the map. Floors are the ones of the maps. | Turn the same map into rooms on the iPhone, with docs/TESTING.md |
| 2026-12-27 | Floors on one map, and maps that turn, schema 24 | On build 98 the owner asked for floor numbers that can be switched, a faster way to edit a pin, buttons that turn the map with the compass turning along, and a tap on the compass for north up. Floors are numbers on what is drawn, in the same map, so they share squares and stairs lead straight up. A map with one floor looks as before. New map from stairs is still there. Edit is first on a pin’s card and goes to the form with its name and kind. “Faint picture” is now “Transparent picture”, the owner’s word. Tested with automated tests and in a browser, not on an iPhone yet. |
| 2026-12-27 | A trash bin while dragging | The owner asked for a small trash bin when a pin is moved, and whenever anything is moved. One shared bin now shows while a game, box, tab, step, line of Up next or card on the board is dragged. It does what removing already did for each: a game goes to Deleted, a box is hidden, a card only leaves the board. Always with Undo, and the buttons stay. It sits to the side of the finger, so scrolling down never lands on it. Saved steps can now also be deleted without opening the to-do. Pins do it too. Seen in a browser. On the iPhone simulator a game went in the bin and came back with Undo. | Try it on the iPhone |
| 2026-12-27 | An address for problem reports | The owner made presspausejournal@gmail.com for the app. Report a problem now opens an email to it instead of the share sheet, and the privacy page and the App Store draft name it. | Send a report from the iPhone. |
| 2026-12-27 | Notepad mode and Markdown | The owner asked for a notes app mode with Markdown that works like Obsidian: folders per game on one side, a clean page on the other, and formatting that shows while typing. It is a second view of the same journal, not a second place for notes. One square switch sits at the top right of Home and of each game. The Notes tab in the menu is now Quick add, and the Notepad box on a game’s Notes tab is Game notes, so only the mode is called Notepad. The Obsidian export gives every note its own file, with working links. Keeping a vault in step is a later wish and not part of this. The storage format did not change. | Write a note there on the iPhone, with docs/TESTING.md |
| 2026-12-27 | $4.99, and a way to the App Store | The owner joined the Apple Developer Program and chose to sell the app for about $5 once, and advertise later. Added a workflow that signs and uploads to TestFlight, the steps to move the owner’s journal, and what is left before selling. The app is now version 1.0.0 and for iPhone only, because nobody has tested it on an iPad. The owner has applied to IGDB, and the app can launch without the lookup if there is no answer. | The owner’s setup in docs/APP-STORE.md, then the first upload. |
| 2026-12-27 | Dates for a year of games, schema 25 | The owner wants the app to show which games were played through the months and the year, also for people who only keep a quick list. Added M3-93. Until now only the newest change of play state had a day, and Beaten saved none. Every change is now kept, and Beaten fills in Finished on, except for a game that goes there straight from Haven’t started, which was most likely beaten before it was added. Changes from before this can’t be brought back, apart from the newest one of each game. Automated tests only. | Look at the pictures of the page. |
| 2026-12-27 | Your year in games | The owner saw the pictures and only changed one thing: the picture to share keeps the covers the player picked, not pixel art. Your year takes the place of Your numbers. Correcting a month by hand is saved only where it differs from what the journal works out, so later months still fill in by themselves. Automated tests and a browser only. | Try it on the iPhone in the build after the one from this night. |
| 2026-12-27 | Ratings typed in any scale, schema 26 | The owner likes larger numbers such as 8.7 or 87%, and ten stars would be too many. A tap on the words beside the stars now opens a number, with a dropdown for stars, out of 10 or out of 100 that remembers the last one. 4/10 and 87% move it by themselves. Everywhere else shows only stars, filled to the exact share. Covers can show a percentage instead, with a switch in Options that is off at first. Half stars by tapping stay. Automated tests and a browser only. | Rate a game on the iPhone, with docs/TESTING.md |
| 2026-12-27 | A checkmark that closes the keyboard | The owner asked for a way to end typing, next to the microphone or with the microphone in the other corner. Added M3-94. IDs 89 to 92 are for tasks made at the same time. The owner then asked for the microphone on the left of the box at all times. It is bottom left in large text boxes and at the left side of the others, and the checkmark is on the right, only while typing. One line uses the keyboard’s own Done key. The storage format did not change. | Try it on the iPhone. |
| 2026-12-27 | Icons and colors for Favorite and Up next | The owner asked for them after seeing plain buttons next to the colored states. Favorite is a gold star, Up next a blue arrow, On hold orange, and Tried it a filled gray, because it means the game wasn’t loved. The same icons are on Home, in its lists and filter, on a game’s page and on What should I play?. The board keeps its yellow and blue strings. Seen in a browser in Beige and One Dark Pro; tests compare the colors in every theme. | See them on the iPhone. |
| 2026-12-27 | Names from a picture of the screen | The owner asked to photograph a game’s item screen and have the app log the items and warn of duplicates, by text only and not by icons. They saw pictures of the pages first, then sent an equip screen to try, and liked dragging a box around the part to read. Added M3-95. IDs 89 to 94 are for other tasks made at the same time. Apple’s own reader does it on the phone, so there is no package, server or cost. An item can now have an amount. The storage format did not change. | Photograph an item screen with the iPhone, with docs/TESTING.md |
| 2026-12-27 | Scripts for videos, schema 27 | The owner asked for a way to develop a script for a review or video essay about a game, maybe only for themself, as a setting, and chose to build it as drawn. It is off until it is turned on in Options. The notes made while playing are the material: they are saved for the script, put under a part and ticked when used, and stay in the journal. Added M3-92. It builds on Notepad mode and on sharing as PDF, text or Markdown. | Write a real script on the iPhone, and say whether the minutes match how fast you talk. |
| 2026-12-27 | Back and forward in Listen | The owner tried Listen, called it pretty good, and asked only for pause, rewind and forward where they were missing. Notes, characters, places and Notepad mode had pause alone. Every page now has the same three buttons, and they go five seconds back and forward, as in Audible, which the owner asked for next. So does the lock screen, in place of a line at a time. With a downloaded voice it is exact. The phone’s own voice only says which word it is at, so there it is close to five and starts at a word. A tap on a line still goes to it, and the owner likes that. The owner then found Listen too large, so outside its own page it is a small speaker, and everything for listening is in one row. A separate app for listening to pasted notes was the owner’s first idea and isn’t planned now. | Try them on the iPhone, also while it is locked. |
| 2026-12-27 | Change many games at once | The owner wanted this before other plans, for people with a long list of games, and chose to build it as drawn. Added M3-96. The button that changes them opens the menu people know from holding one game. Holding still moves a game or opens its menu, so picking has its own button. Many games are changed to tidy up and not because they were played that day, so Your year doesn’t count it. The storage format did not change. | Try it on the iPhone with a long list. |
| 2026-12-27 | Build 103 sent, with schema 27 | The owner asked for one build with everything instead of several to test. It was made from `1f010c7`, with version 1.0.0, and holds pull requests 60 to 79 and 81 to 83. The full simulator tour ran on that code in three parts (52072835339, 52072843687, 52072851924). What failed there was looked at one by one, and the checks were at fault: some counted on others that had not run, some lost a race with a slow Mac. After fixing them, maps, the timer, the lookup, the lock, the banner, page colors, a shared picture, the Photos album and dragging a game passed (52080183553, 52080196168, 52080220760, 52083881504, 52083893048). Not seen on the simulator: reading names from a picture, the game’s name on the Lock Screen, and the clock strip with another app’s live activity. Nothing in it was checked on an iPhone yet. | Install it on the iPhone, move a tab, and try the new pages. |
| 2026-12-27 | Steps and counts in Quick add | The owner asked why a to-do in Quick add couldn’t have steps or numbers. It only saved the words. Add steps and Count now show there once To-do is picked, the same as in + To-do, and can be ignored. They also asked for the message after saving to take them to what was saved, so a tap on its words does that everywhere something is saved or moved. The storage format did not change. | Try both on the iPhone, with docs/TESTING.md |
| 2026-12-27 | Did, going and Try it here, schema 28 | The owner agreed to three ideas from a feature review, drawn together first, as long as they don’t lose the difference between what was done and where the player was going. Added M3-97 and M3-98. ID 96 is for a task made at the same time. A check mark is always what you did and an arrow always where you were going. The next step can be a to-do, and changing either needs no session. Things that may open a door or solve a mystery are only suggested, by the words the player wrote. Two new tables: one for where the player is going, one for suggestions they took off. | Come back to a game on the iPhone and press Update. |
| 2026-12-27 | Quick wins on Home and in Quick add | The owner agreed to four small changes. Welcome back opens from Recap at any time, and still by itself after three weeks. What should I play? is on Home under Up next, and in Options under the same name. The window on Home is called Continue playing until a session is open, then Now playing, also while it is paused. Quick add starts with the game whose timer is on, or the only one with a paused session, with No game yet beside it. As soon as something is typed or picked, it stays as it is. The storage format did not change. | Try all four on the iPhone, with docs/TESTING.md |
| 2026-12-27 | Misc is called General | The owner finds that Misc sounds like a last option, and it is the first. The category is called General wherever it shows, and comes first unless another one is picked. Saved notes, tabs and links keep the ID `misc`, so nothing moves and older backups read the same. No export ever had the word. | None. |
| 2026-12-27 | Home’s list, and text that slides | The owner said the list needs work, asked for little covers and for lines that scroll instead of ending in “...”, and noticed that the list has no status colors. Each line now has a cover, a box in the color of its state, and its facts in fixed places. A title that doesn’t fit slides by once, one after another, also under covers, on tabs, title bars and the session bar. The storage format did not change. Seen in a browser and on an iPhone Duo simulator, where the title slid and VoiceOver read it once. Not on the iPhone yet. | Try it on the iPhone, with docs/TESTING.md |
| 2026-12-27 | A pixel player with levels and badges, schema 29 | The owner asked to gamify the app a little: achievements for the app, a small bar with levels for every finished game, and a cute pixel person to dress up. It took seven rounds of pictures, and the owner’s own drawing decided the shape. Added M3-99. The app’s own achievements are called Badges, so they don’t mix with those of a game. They only count things and never name a game, so they give nothing away. All the art is ours. Two new tables: finished games, which stay when a game is deleted, and badges. | Finish a game on the iPhone and see the message. |
| 2026-12-27 | Notepad mode’s folders move | The owner tried build 103 on the iPhone: notes in the side bar couldn’t be dragged or changed, and a swipe from left to right left Notepad mode instead of opening the folders. That swipe now belongs to the folders, and only the square and Back leave. Everything in the folders is held and dragged as in the rest of the app. The order a player gives notes there is kept and also counts on that tab of the game. It uses a column that was there for the steps of a to-do, so the storage format did not change. Part of M3-90. | Drag some notes on the iPhone. |
| 2026-12-27 | The year box on Home moves down | The owner saw it in build 103 and didn’t want it above Now playing, or anything squeezed by it. It now sits under the Playing shelf, or under everything above the games when there is no such shelf. Covers and shelves keep their size with it, checked in a browser at the sizes of an iPhone Duo, closed and open, and with larger text. When it shows stays the same: December 26 through January, until Not now. | Look at it in the build after 103. |
| 2026-12-27 | Quick add above the keys | The owner sent a picture of build 103 on a closed iPhone Duo: with the keys up, the game row lay over the text box, and the rows were cut off. The window had a fixed height, and a note with a game needs more. The text box now takes what the rest leaves, rows are never squeezed, and with little room Save goes beside Note and To-do. It passed on a closed iPhone Duo simulator (52119229941). With large text the page scrolls there. The storage format did not change. | Write a note in Quick add with the keys up |
| 2026-12-27 | The checkmark slides up | On build 103 the owner didn’t like that the checkmark falls down, and asked for it to come up from underneath, not over anything. It used to show before the keyboard had arrived, so it moved along while the page changed size. Now it waits for the keyboard and slides up from under the edge, in every text box and Notepad mode. With Reduce Motion it is just there. | Try it on the iPhone. |
| 2026-12-27 | Boxes on a picture of the screen | The owner tried M3-95 in build 103. Pulling the window down by accident made the box clumsy, and they asked for a full window where they can add or remove as many reading areas as they want before confirming. The first read also missed everything that was equipped, while a box around it worked. So the picture now opens full screen with a mark on every word that was found, and the reader looks closer at every piece of it by itself. The storage format did not change. | Read the same equipment screen on the iPhone again, with docs/TESTING.md |
| 2026-12-27 | Large text boxes open over the page | The owner wanted a text box to fill the screen when tapped, with the Markdown buttons and a switch to Notepad mode at hand, and a box that isn’t crowded. They chose from pictures: one bar over the keys that slides, with everything in it, Listen too. The arrow in the bar only closes the keyboard, because leaving with it would confuse people. A small arrow on top brings the box down, and a strip of the page stays in sight, so it is clear where it came from and that it isn’t Notepad mode. Added M3-100. The checkmark in small boxes is now the same arrow. This replaces the way Quick add made room above the keys. The storage format did not change. | Write a note in Quick add and in Game notes on the iPhone. |
| 2026-12-27 | Phonon in place of Kitten Micro | The owner asked for a really high-end voice for Listen, compared samples of Ming, Phonon and Kokoro, and liked Phonon and Kokoro. Kitten Micro was “not great”, so Phonon replaces it. Added M3-101. ID 100 is for a task made at the same time. Its library comes from its makers, and everything in it is free to use in a paid app. It is a larger download, 96 MB instead of 41. | Listen to it on the iPhone, also locked. |
| 2026-12-27 | Kokoro said every long A wrong | Making new samples showed that Kokoro turned “gate” into “gut” and “take” into “tuck”, since it was added. One number in the app’s list of its sounds was wrong. It now has the one from Kokoro’s own file, and a test holds all five of that kind. | Hear a recap with Kokoro on the iPhone. |
| 2026-12-27 | More engines and British voices to choose from | The owner likes British voices best, and Pocket TTS above Kokoro, and wants to offer most engines and let people choose, as long as the app stays small. Added M3-102. Phonon’s British voices were in its download already. A British voice adds 0.26 MB for Kokoro. Misaki’s British word list has an unclear origin and Britfone’s names commercial dictionaries, so neither is used. Pocket TTS needs credit, and its voices Cosette and Jean are not for commercial use. | Time every engine on the iPhone Duo with the voice test app. |
| 2026-12-27 | Pocket and Qwen3 join Listen | The owner wants every engine of the listening test in the app for now, to take out what doesn’t hold up while testing. Pocket is 270 MB and Qwen3 1.1 GB, both optional. Ming stays out: it needs the graphics chip, takes about 1.6 GB, and it isn’t clear that its voices may be used in a paid app. | Time each on the iPhone Duo, also locked, then choose what stays. |
| 2026-12-28 | iOS’s list of voices no longer holds up downloads | On the simulator the speed test and a download stood still for minutes while iOS made its list of voices, because Expo runs the calls of all modules on one queue. That call and the voice engines now have queues of their own. In the next run Kokoro was there after 4 seconds and Pocket after 17. A voice that arrived but can’t be made ready now says so and why, instead of blaming the connection. That showed the cause for Pocket and Qwen3: the app opened a voice a moment before its last file was in place. It waits for that now, for Kokoro too. | Open the Voice page on the iPhone and download a voice right away. |
| 2026-12-28 | Qwen3 leaves Listen | On the iPhone Duo it kept up, but the owner heard sighs and laughs that aren’t in the text. It was also the largest download and the slowest to start. Phonon, Kokoro and Pocket stay, with 21 voices. Pocket now runs on the processor alone, which took 183 MB of memory there instead of 445. | Try Kokoro on Core ML with the phone locked for ten minutes. If it holds up, it can take the place of the Kokoro in Listen. |
| 2026-12-28 | Kokoro moves to Core ML | The owner heard Kokoro on Core ML on the iPhone Duo, found it really good, and it kept talking while the phone was locked. It did a seventh of the work there and used 2 joules instead of 148. So it takes the place of the Kokoro in Listen, with the same six speakers. The download is 168 MB instead of 114, and it needs iOS 18, so iOS 16 and 17 have only the phone’s voice. ONNX Runtime, 19.5 MB of code, left the app. Older downloads of Kokoro and Kitten Micro are removed. | Listen to all three voices in the next build, also with the phone locked. |
| 2026-12-27 | Boxes under the keys | The owner asked that no page has Quick add's squeeze. No other page cuts its rows, but on the closed iPhone Duo simulator (52124565604) a text box low on a page could end up under the keys, such as Where are you going next. Every text box now scrolls above them, in `above-keys.tsx`, also on pages that slide up. | Tap the lowest box of a few pages on the iPhone. |
| 2026-12-27 | Build 113 sent, with schema 29 | The one build after 103. It was made from `ebbb899`, with version 1.0.0, and holds pull requests 80, 84 to 91, 93, 94 and 96 to 102, and 105. On the simulator, two of four parts of the full tour found nothing wrong in the app (52133821839 on `0e40071`, 52149514923 on the same code as the build), and Quick add above the keys, the checkmark, Welcome back and the text boxes of about 26 pages passed on `12f8534` (52140187005, 52140184998), except one box with its bottom edge cut off at the largest text size. The build looks again for that one. GitHub had no Mac for the rest until after it was sent. Then restoring from Files, sharing into the app, the lock, the Island, and moving boxes and tabs passed on the same code (52163087705, 52163097550), and so did every text box (52156380091). Dragging a page in Notepad mode's folders was missed on a slow Mac there, after it had passed before the merge, and the clock strip beside another app's live activity could not be tried, because the simulator would not open Clock. Nothing in it was checked on an iPhone yet. | Install it over 103, and look at the lowest text box of a few pages, the checkmark, Notepad mode's side bar and reading a picture. |
| 2026-12-27 | Up next and Favorite behind the status icon | The owner sent a picture of build 113: the menu behind the status icon at the top of a game's page had the six play states, but not Up next or Favorite. Both are there now, in a row called Lists under the states, because they go together with any of them. Each has an Undo, and one taken out of Up next goes back to its place in line. The menu of a held game uses the same row. The storage format did not change. Seen in a browser, and tests/status-badge.test.tsx. | Try it on the iPhone in the build after 113. |
| 2026-12-27 | The keyboard comes up at once | The owner asked for the keyboard as fast as possible after a tap in a text box or Notepad mode. In a text box it starts on the tap. A film on the iPhone Duo simulator showed it going down and up again on the way to Notepad mode and back, and starting late after a tap in Notepad's words. Now the app asks for it on the tap, before the page is drawn, and keeps it up between the two. Opening a text box in Notepad mode no longer fades or waits for the last page. | Tap in a text box and in Notepad mode on the iPhone, and switch between them while typing. |
| 2026-12-28 | Games from Steam | The owner wants a Steam import, local at first. Added M3-103. ID 100 to 102 are in open pull requests. A tool on the PC makes the list with the player's own key, so there is no server and no key of ours. It covers the first step of M4-47 too. New games in a list can now be picked, because a whole library is a lot. The storage format did not change. Asking Steam from the app itself, or signing in with Steam, waits for the owner: Valve's terms don't say whether a paid app may. | Run both tools on the PC and bring a list in on the iPhone. |
| 2026-12-28 | Beaten and a rating while adding a game | Asked for by the owner. Add a game has a box under the title with the six play states and the stars, both optional, so a title is still all it takes. It saves in one step, and a rating that is still being typed counts too. A game added as Beaten keeps Finished on empty, as before. The storage format did not change. Seen in a browser, and tests/add-game.test.tsx. | Add a game you beat on the iPhone in the build after 113. |
| 2026-12-28 | Finding a game in a large library | Asked for by the owner. With more than ten games, picking a game in Quick add, for a voice memo or for something shared has a box to find it by name, also in the row over the words. Lists start short, so thousands of games open at once. Search on Home already led straight to a game. It now finds titles without their signs, such as “kings field”, and says the system and play state of each. The storage format did not change. Seen in a browser with 3,000 made-up games, and tests/find-game.test.tsx. | On the iPhone, find a game from the row over the words in Quick add. The keyboard has to stay up. |
| 2026-12-28 | Collections are easier to reach | The owner wants custom categories for games. Collections already were that, but hard to find. Now they are in the menu of a held game too, and on a game’s page they show in the Status box as soon as there is one, no longer behind More lists. They will be the player’s own shelves in the bookcase the owner approved, which needs a new storage format and comes with it. The storage format did not change here. Checked with tests/select-many.test.tsx and tests/at-a-glance.test.tsx. | Hold a game on Home and put it in a collection. |
| 2026-12-28 | A base for more than games | The owner wants the game app built so that a later, bigger app can grow from the same code, and wants the base laid now. Added M3-104. Records get a kind, collections an emoji and an order, and a new table keeps how a game stands on a shelf. The storage format goes to schema 30. Nothing on screen changed. Renaming the games table to something general was turned down, because it would touch every query and backup and give the player nothing. Building the bigger app isn't approved. | The bookcase uses it next. |
| 2026-12-28 | An emoji and an order for collections | Part of making the owner’s custom categories ready to be shelves in the bookcase. The Collections page moves them by holding and dragging, or with arrows, and the bin deletes one with Undo. Each can have an emoji in the theme’s color, which shows wherever the collection does except in the Show list on Home, whose page the bookcase changes anyway. It uses schema 30. Checked with tests/collections-screen.test.tsx and in a browser. | Order your collections and give each an emoji on the iPhone. |
| 2026-12-28 | Games stand in a bookcase | The owner asked for shelves that feel good to move games on, a little like Apple Books but better, and tried a page to play with first. They chose boards of one height, turning with two taps, stacks, dividers for genres and names of shelves on cards without tape, and asked to keep the calm version, now called Simple. Added M3-106. Each box is drawn from three flat sides, so no 3D engine is needed. The storage format did not change. Not in this first version: pictures of your own on spines, and a card with your review beside a favorite. | Try it on the iPhone. |
| 2026-12-28 | Several bookcases | The owner asked to tap a name to go to another bookcase, without scrolling up first, and chose a slim row of names that stays on top over arrows, because arrows don't say where they lead. Added M3-107. Collections and favorites are the bookcases, so there is nothing new to fill or keep. The storage format did not change. | Make a few collections on the iPhone and go between them. |
| 2026-12-28 | Small sounds | The owner likes the idea of rustle and sliding sounds, to make everything pleasing. Added M3-105. Of eleven made-up sounds on a page they liked two: the pencil for a tick and the thump at the end of the trash bin. The rest were bad, mostly scratchy. Short recordings of real things took their place on the page, and the owner likes these much better, so they are in the app. They are by Kenney and in the public domain (CC0). They picked one for each moment and called them good enough for now. The storage format did not change. | Hear them on the iPhone. |
| 2026-12-28 | Build 149 sent, with schema 30 | The one build after 113. It was made from `40abf24`, with version 1.0.0, and holds pull requests 103, 104, 107, 108 and 110 to 120. All 1,272 tests passed on it. On the iPhone Duo simulator, a journal in the format of build 113 was updated with every game, note and collection still there, and Home as a list, selecting, Quick add and holding a game passed (52274366917 on `ca6168e`, before the last fix). Bookcase and Bookcases passed on nearly the same code (52268594978). Most of the full tour ran on `4d8f804`, before the bookcase, voices and sounds, and found nothing wrong in the app (52236501526, 52236512471, 52241189719). Its Timer check was cut off by the simulator, and reading names from a picture and another app’s live activity can’t be tried there. The fix for Sort after a drag (120) had only its tests when it was sent. | Try the bookcase, sounds and voices on the iPhone, with the steps in `docs/TESTING.md`. |
| 2026-12-28 | Your own pictures on spines | The owner asked for the extra settings from the page they tried, and this was the one still missing. Added M3-108. The picture belongs to the game, not to a copy or a shelf, so it is the same everywhere. The storage format is now 31, with one new column. | Try a picture of a real case on the iPhone. |
| 2026-12-28 | A note right from a pin | From the roadmap the owner agreed to. After a pin is dropped its card opens by itself with + Note first, and leaving it alone is fine. A note about a place or a character is linked to that, as from its own page. A note about something else written down keeps what it is about, and both pages show the other. The card says how many notes there are. The map slides down when the card would cover the pin. The storage format did not change. | Drop a pin and write a note from it on the iPhone. |
| 2026-12-28 | Outlines for scripts | The owner wants more of the roadmap built, and this was on it. ChatGPT’s review suggested it for people who speak freely. Added M3-110. Talking points show how many points there are and no time, because nobody can tell from short lines how long someone talks. The names and questions are fixed and ours, and the app still writes no sentence. The storage format did not change. From the same review, more than one script for each game, a length and speaking speed typed by hand, and a picture at one spot in the script are not in this. | Start from Talking points on the iPhone and talk from it once. |
| 2026-12-28 | A timeline for each game | The owner agreed to it on the roadmap and wants as much of that built as possible before January. A page to try came first, and the app follows it. Added M3-111. ID 109 is in an open pull request. Everything on it is worked out from what the journal already keeps, so the storage format did not change and old journals have a timeline at once. Sorting a game on the day it was added isn’t a milestone, and the day given in Finished on counts for more than the day Beaten was tapped. | Slide along the strip on the iPhone and see if the days are right. |
| 2026-12-28 | Several scripts for one game | It came from ChatGPT’s review: a review and an essay shouldn't have to share one script. Added M3-112. A game with one script looks as before. The storage format is now 32: scripts have a name, and a number that says which was opened last. The sample game has a second script. Not in this are a length and speaking speed typed by hand, and a picture at one spot in the script. | Write a review and talking points for one game on the iPhone. |
| 2026-12-28 | Starting layouts | On the owner’s roadmap, from ChatGPT’s review. The owner tried a page of it first, and then asked for two choices with the others behind More, named Simple and Full. Added M3-114. ID 113 is in open pull requests. The storage format is now 33: a game can say which tabs it starts with. Older games stay as they are. Which boxes are shut is shared by all games, so no layout shuts one. Not in this from the same review are another Home for collectors, a question about layouts at the first start, and templates with fields of their own. | Add a game with Simple and one with Story on the iPhone. |
| 2026-12-28 | Two taps turn a game again | With its back up close the owner couldn't see a game turn on its shelf. So the round arrow left the back, and two taps turn the game where it stands instead of going into it. The arrow comes up beside the names of the bookcases once games are selected. Let's play! was on the back for a moment and left it again, because two large buttons there looked like the same one. A session starts from the game's page. |
| 2026-12-28 | One lively bookcase | The owner found Cozy too much like the calm one: it had to be more different or be the base. Its looser movement is now how every bookcase moves, with one leaning spine at most, and Options only has Bookcase and No bookcase. Select has a check box. |
| 2026-12-28 | A tap shows the back of the box | The owner tried the page with boxes several times that day and set what each touch does: a tap brings the back up close, like holding a game up to your face to look at the details, two taps go in, and a hold moves it. They found the bin annoying where it popped up, so it peeks from the corner, and asked to tick several games and move them at once. Added M3-109. It takes the place of turning with two taps, from M3-106. Left out: X marks on shaking games, because the bin does that, arrows at the ends of shelves, because a shelf slides along while a game is dragged to its side, and a mode for moving without holding, because Select does it. The storage format is now 34, with one new column. | Try it on the iPhone. |
| 2026-12-28 | A bookcase that keeps up with the finger | The owner wanted the back of a box sooner, and ideas for movement from ChatGPT’s list were picked for the app. Added M3-113. Left out: boxes that look different for each system, more sounds, stacks that fan out, a menu for an exact spot, and speed of the page that follows how far the finger goes. Shelves that stop neatly, a slider on long shelves and dragging onto the name of another bookcase are tried on a page first, and so is a case that opens. | Try it on the iPhone. |
| 2026-12-28 | A switch to keep notes in Obsidian | The owner first asked for a plugin inside Obsidian and then chose a switch that uses a folder in the vault instead, with new games added there. Added M3-115. The app still keeps everything itself, so it works without the folder and nothing is lost with it. A note deleted in Obsidian is written there again, because a file can also be missing for other reasons, and deleting is done in the app. The one-time export into a vault is gone, because the switch does the same and stays up to date. The storage format is now 35, with one new table for what both sides last agreed on. | Try it with a real vault once the app comes from TestFlight. |
| 2026-12-28 | A clearer back of the box | The owner found the bar code cut off on the iPhone and wanted the play state as an icon in the corner, and a game to be selected by holding it and letting go, for turning it. Added M3-116. Left out: the six buttons with words on the back. | Look at the back on a shut iPhone Duo, and hold a game and let go. |
| 2026-12-28 | The box opens like a case | The owner wanted a game to open like a case that clicks open, tried it on a touchable page, and picked the speed, the wait and the thickness. Added M3-117, with a quick note, a few settings and the colors of the cover on the back. Left out: a latch on the side, Open on the side of the case, an upright case whose lid goes up, sparks and light on the click, and cases by system. | Hear the click on the iPhone. |
| 2026-12-29 | Build 163 sent, with schema 35 | The one build after 149. It was made from `e007d93`, with version 1.0.0, and holds pull requests 121 to 145. All 1,369 tests passed on it. On the iPhone Duo simulator (52417849855), a journal in the format of build 149 was updated with every game, note and collection still there, and Bookcase, Bookcases, Home as a list, a picture on a spine, Obsidian and Listen passed. Maps, dragging a game and the downloaded voices stopped at checks that looked at the wrong thing, and are run again. The case was never seen while it moves there. Nothing of it was tried on a real iPhone when it was sent. | Try the case, moving many games and the note from a pin on the iPhone, with the steps in `docs/TESTING.md`. |
| 2026-12-29 | The owner's own case sounds | The owner recorded a real case opening and shutting, and heard both cuts beside the VHS case on the touchable page. They made the softer cut the default and kept the other two as choices in Look and feel. Left out: the VHS case close up, softer and as it was. | Hear all three on the iPhone. |
| 2026-12-29 | A box for each console | The owner wanted boxes like those of each console, with realistic thickness, made-up names in the way some video games do it, a parody of each look, and gags about the boxes, and wrote the final list of names. Added M3-118. Left out: anything copied from a real logo or box, a logo on the cover art, the year on the shelf where the made-up name takes its place, and for now cardboard flaps that open. | See the shelf on the iPhone. Check the names for trademarks before the app is sold. |
| 2026-12-29 | No trash bin while dragging | The owner found it still too easy to delete something by accident and wanted a switch or no bin. It no longer shows for anything that is dragged, also in a journal that updates. Trash bin while dragging, in Look and feel, brings it back. Everything it did is also in a menu or a button, which was checked for games, selected games, boxes, tabs, steps, Up next, collections, parts of a script, cards, pins, the marker and Notepad mode. | Drag things into the corner on the iPhone. |
| 2026-12-29 | A solid case, and one Back | The owner saw on the iPhone that the inside of the case showed through its side while it moved, and circled the large Back under a game’s page. The case is now shut on all sides until it clicks, the booklet lies behind the edge of its half, and Back is only in the strip, or on the picture of the game where there is no strip. Left out: Back where Open was. | Look at the case as it opens and shuts on a shut and an open iPhone Duo. |
| 2026-12-29 | The shelves stay where they are | The owner saw Home scroll all the way up now and then after a box went back. A tap on Home, or at the clock, scrolled the shelves behind a box that was up close. The Home tab now puts the box back, and nothing behind it scrolls. | Put boxes back with the X, the Home tab and a tap at the clock, far down the page. |
| 2026-12-29 | The current game beside its console, schema 36 | The owner designed it on a touchable page over an evening and asked for all of it in one build. Added M3-119. The Now playing box left the bookcase, goals got a place of their own, and Let's play! became Start session. Left out: turning the box on its shelf with two taps, swiping the back around, returning to the back of the box after playing, and opening like a case where there is a stand. | Play a few games from different systems, and look for the goals set before the update. |
