# Press Pause

iPhone-first video game journal and backlog tracker. The owner is Mitch, who develops on Windows and tests on an iPhone.

## Read first

- `docs/BRIEF.md` is the product brief and the only record of task status. Read sections 1 to 5 before coding.
- `docs/PLAN.md` has the build order and the open decisions.
- `docs/research/COMPETITORS.md` covers similar apps. Read it before building a feature they already have, and add what you learn. Never say an app was tested when only its website was read.
- `docs/research/SUPPLIED-RESEARCH.md` was written by ChatGPT and has not been reviewed. The brief and plan win where they differ.

## Current milestone

M0, first usable build. Nothing is started. The next task is M0-01.

## Run and test

There is no app yet. M0-01 adds the real commands here.

## Decisions so far

- React Native, Expo, strict TypeScript and SQLite.
- Match the Expo SDK to the version Expo Go supports on the App Store, so M0 runs on the iPhone for free. See `docs/PLAN.md`.
- Keep the app name in configuration. Do not build it into storage keys, backup formats or record IDs.
- The first launch leaves out M2-27, M2-28 and M2-30. M1-69, basic backup, comes straight after M0.
- App Store title "Press Pause – Game Journal", subtitle "Video Game Tracker & Backlog". Both are provisional.
- One retro layout, called Desktop. Themes change colors, plus beveled edges in one. `docs/design/THEMES.md` has the rules and `docs/design/themes.json` has every color. The default is Beige in light mode and Brown in dark mode. Do not bring back large rounded buttons or gradient covers. The logo is `docs/images/logo.svg`.
- No recruited testers or player studies. Mitch uses the builds, and we fix what gets in the way.

## Rules

- Do not spend money, register names, contact providers, publish, or send journal data anywhere without Mitch's explicit approval.
- Mark a task `[x]` only with evidence on its Evidence line. Say which checks ran on a real iPhone.
- `tools/tracker.html` parses the brief. Keep the `### M0 · P0 · Name` headings, the `- [ ] **M0-01 · Title**` lines, and the Needs, Build, Verify and Evidence lines in that exact form and order. A task may only need tasks listed above it.
- Never renumber or reuse a task ID. New tasks get the next free number, starting at 70.
- Test fixtures are synthetic. Never commit a real journal, backup or key.
- The README roadmap is a summary of the brief. Tick an item there only when every brief task behind it is `[x]`, and update the status note when a milestone ships.
- README images: `banner.png` and `roadmap.png` come from `docs/images/source/*.html` in Chrome at 2x scale. `concepts.png`, `themes.png` and `iphone-duo.png` come from `docs/design/mockups.js`. `app.png` shows real screens from the web preview at 390 by 844 with made-up games. Update it when the screens change, and label concepts as concepts.
