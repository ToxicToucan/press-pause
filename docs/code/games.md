# Games, sessions and time

Read this before changing play states, the timer, the recap, playthroughs, ratings, years or the pixel player.

## Percentages and ratings

Percentages are stored in tenths on `library_entries`. A rating is a percentage too (`score`), with the scale it was typed in (`score_as`), so 8.7 out of 10 and 87 out of 100 fill the same 4.35 stars. `src/domain/games/score.ts` reads what is typed, and `RatingInput` is where it is given: stars to tap, and words that open a number with a dropdown for the scale. The scale shows only there, everything else shows stars, which Mitch chose.

Only covers can show a percentage instead (`coverPercent` in settings, off by default), so draw a rating on a cover with `CoverRating`. Empty means unknown, never 0.

## The timer and sessions

The timer saves start and end times in `plays` and never runs in the background. A stopping point that claims a session holds its minutes from then on. See `src/domain/sessions/play-time.ts`. A session is a row in `sittings`, from Start session to I'm done. Pausing never ends it, and each game can have one open.

Goals belong to the game and not to a session, which Mitch asked for: a to-do with `goal_at` is one, picked at `/game/[id]/goals`, and Goals is a box of its own on a game's page and on the back of its box. `sitting_goals` only keeps which ones a session had when it ended, for its recap. One button goes Start session, Press Pause, Unpause, with I'm done beside it, in `session-button.tsx`.

During a session that button is also the timer, which Mitch asked for, and `TotalTime` on a game's page is the way to correct the time. "Time my sessions" in Options, Timer and widget (`timer` in settings) turns the clock off: sessions then open without a row in `plays`, `useSessionClock` says `untimed`, and only I'm done shows. The words are Mitch's and live in `session-words.ts`. Start session starts at once and opens nothing (`useStartSession`).

After three weeks away its message leads to Welcome back. The button is filled with the theme's accent while playing and plain while paused, and the shape of the icon tells them apart. In the Island `readableOnBlack` lightens colors that would vanish there. The Library's status colors are only for play states, Favorite and Up next, drawn by `StatusTag`.

`AboveSessionBar` puts the running game's bar under every page but its own and modals, and not on Home while Now playing shows that game (`shown-session.tsx`). The note at the end can be skipped, so a session can be only a time, and the recap uses the newest one with words. No notes writes `nothingNew`, and the recap then adds that line above the last real note instead of replacing it.

I'm done first offers No notes and Session notes at one size, because Mitch wants nobody overwhelmed. The notes ask only what happened (`notes`) and what's next, and a game's extra questions only if they were answered last time, in `session-questions.ts`. On a game's page the recap is the `stops` part, a box that opens in place.

The notes of a session can say which save it was, in the player's own words (`save_slot`), as one of those extra questions.

`useKeepAwakeWhile` in `src/state/keep-awake.ts` keeps the screen on for whatever asks. Options, Timer has a switch for it while the timer runs, off by default because it uses the battery. A pause lets the screen go dark.

## What you did and where you’re going

What you did and where you're going never mix, which is Mitch's rule. A check mark is what you did: history in `sessions`, only ever added to. An arrow is where you were going: one thing, which changes. `RecapLines` draws them as two halves, and the forms are two panels. Going is typed or points at an open to-do, whose words are never copied. A row in `goings` holds it, for a session (`session_id`) or by itself from Update.

`goingOf` in `src/domain/sessions/going.ts` finds the newest one that says something, so a session with no word about it keeps the last. A linked to-do that is finished moves to Done since then, under what you did, and the recap asks "Where to next?". One that is deleted or has a hidden next step counts as nowhere. So ask `buildRecap` for `going`, and never read a session's next step by itself.

## Update

Update (`/game/[id]/going`) changes both without a session. What is typed about what you did becomes an entry of its own there, and never changes an older one.

## The recap

`src/domain/sessions/recap.ts` builds the recap from the player's own words. It never guesses.

## Welcome back

`/game/[id]/start` is Welcome back. `openWelcomeBack` opens it from Recap at any time, and Start session offers it after three weeks away (`longBreak` in `dates.ts`). It is a `BoxPage` around the same `StartForm`, with the button in its `footer`. Its boxes are `backBoxes` in settings. `describeDay` counts in weeks from there on. Pinned has the pinned notes, without to-dos, because those are under Goals.

## Controls

Controls are one text in `library_entries.controls`, a line for each, shared by all playthroughs. Their box is there once something is written, last on the page and on Welcome back. Photos of them are rows in `photos` with `is_controls` and no playthrough, so every playthrough shows them. `useHasControls` says whether there is either. It `startsShut`: `closedBoxes` then holds `game.controls.open` for one that was opened.

## Playthroughs

A playthrough is a row in `playthroughs`, and `src/storage/playthroughs.ts` starts and switches them. Every page reads only the one with `is_current`. `library_entries` holds the play state, progress, review, stars and extra minutes of the current one. The others keep theirs on their own row, and switching trades them. A new table about what the player found needs a `playthrough_id`, a filter on the current one, and a line in `eraseRow` for `run` in `trash.ts`.

The Notes page, cover and tabs belong to the game. Stars start as they were.

## Finished games

A finished game is a row in `finishes`, once for each playthrough. `noteChange` writes it, and only Undo takes it out, by its `change_id`. So a level never drops, also after Delete forever. `kind` is `before` for a game finished before the app, and those count up to `headStart`. The sample game never counts. Badges are worked out from counts, kept in `badges` once seen, and never name a game. The words are Badges for the app and Achievements for a game.

No streaks, reminders, deadlines or comparing. The switch (`player` in settings) hides all of it, and finished games still count. A message with more than text in it goes through `useUndo` as its `body`.

## What a game is about

`games` keeps a description, developer, publisher and players, from the lookup or written by the player. Lists of games don't carry the description, because it is long: read it with `useDescription`. `edit` leaves it alone when it isn't given. The lookup only fills in what is empty (`fillAbout`), and `getDescription` never guesses which game it is: without a match for `lookup_id` the player picks. `pickSame` decides that. A game that was never looked up counts only when a single answer has its whole title and fits its platform and year.

`/descriptions` does the same for the whole library with `getDescriptions`, one game every 2.5 seconds, because the server takes 30 questions a minute from one address. It runs only while the page is open, and saves each game at once.

On the back of the box it comes first for a game that wasn't started. Later the player's own story does. A wide back has it under the pictures. Who made the game is in the small print there, and under the description on a narrow one, where the small print would take too much room.

## Changes of play state

Every change of play state is a row in `state_changes`, for the months a game was played in. The app writes it with `noteChange`, not a trigger, because switching playthroughs also changes `play_state` and is no change. Anything new that changes the state has to call it. Undo uses `games.undoState`, which takes the row out again. Beaten fills in Finished on when that is empty, but not straight from Haven't started, because that game was most likely beaten before it was added.

## Your year

Your year is `/numbers`, a `BoxPage` without an `order`, so its boxes stay where they are. `src/domain/games/year.ts` works out the months of each game from play time, changes of play state, what was written and Finished on, and `journal.years` reads all of that. `played_months` keeps only what the player corrected at `/game/[id]/months`, where it differs. Playing a game again after a month was taken out counts again.

The rules for what counts as played are in `saysPlayed` and `workOut`: adding a game isn't playing it, and one marked right after it was added was most likely played before. A game with `hidesProgress` never shows as beaten there. The sample game is left out as soon as there is anything else. `finished_on` can also be only a month (`2026-03`) or a year, so read it with `formatDate` or `shortDay`, never with `new Date`.

The box on Home (`year-on-home.tsx`) shows from December 26 through January, until Not now. It sits under the Playing shelf, because Mitch didn't want it above Now playing.

## The timeline

What you did, the first of the two timelines of a game (`/game/[id]/timeline`), stores nothing. `src/storage/timeline.ts` gathers what screens may show of the open playthrough, `src/domain/games/timeline.ts` turns it into days and decides what counts as a milestone, and `timeline-strip.tsx` is the strip a finger slides along. A new kind of record that has a day gets a line in `toTimeline`. Only how it is looked at is saved (`timelineOrder` and `timelineView` in settings).

The button View has the list and Sideways, for both timelines. Sideways (`timeline-sideways.tsx`) is one line from left to right, always first to last, with a round sign for each date and the words across from it, after a picture Mitch sent. In What you did the line has the color of how the game stood (`statesOn`), so a color there always means something. The story has no states, so its colors only take turns. A day shows its three main things (`mainMoments`), and its sign opens the whole day in the list. Each column holds everything that can be tapped, because iOS ignores touches outside a view's own edges. Events aren't dragged there: holding one opens its menu with Move earlier and Move later.

The player's own events are rows in `events`, in `src/storage/events.ts`. One with a `day` is a milestone in What you did. One without is in The story, the second timeline (`story-timeline.tsx`), where `position` is the player's order and `story_date` is any words. Those are never sorted by the app: `placeInStory` in `src/domain/journal/event.ts` only suggests a place for a new one, by the numbers in dates written the same way. It has two kinds because Mitch asked for a timeline creator with dates and didn't say which.

`Screen` draws `tabs` twice, so what both copies show has to live in the page, and the pinned one stays while the page is `locked`.

## What should I play? and the year picture

`/pick` (What should I play?) only reads. `src/domain/games/pick.ts` says which games can be picked and why, `src/domain/games/numbers.ts` adds up time. Time without a day and sessions without a length are named on the page, never counted as 0. `/year` looks back on one year, with a picture to share from `src/domain/pictures/year-picture.ts`: the covers the player picked, which Mitch chose over pixel art, with counts and time, and never words from the journal.

It is one Svg, so `toDataURL` can share it without another package. What the player leaves out is in the settings `yearLeavesOut` and `yearHidesTime`.

## Reviews and thoughts

What the player thought at different times is rows in `reviews`, next to the one review on the game, and none ever replaces another. Ratings for parts, such as Music, are a list in `part_stars` on `library_entries`, traded with the playthrough like the main one. Older rows there still have `stars` from 0.5 to 5, and `readPart` takes both. `src/domain/games/review.ts` has the rules.

## Achievements

Achievements the player makes up are rows in `achievements`, each for one playthrough, with `earned_on` as a day. One can point at a to-do, which only makes it ready: the player always earns it. Never mix them with official ones, which would come from M4-46 or M5-56. Their tab is off until there is one, and `AchievementsLine` in the progress box is the way in. `src/domain/journal/achievement.ts` has the rules.

## The pixel player

The pixel player is in `src/domain/app/player.ts` (choices, levels, badges) and `player-art.ts` (shapes on a grid of 41 by 56), and `PlayerPicture` draws it. Mitch drew the shape: a big round head, long thin eyes, a "-" for a mouth and a tiny straight body with hanging arms. No animals, never curvy, never "he", and never a copy of someone else's character. A new choice needs a line in its list, a shape, and a `level` if it has to be earned.

Themes with few colors get theirs from `inks`.

## Send to a friend

`/game/[id]/share` (Send to a friend) makes a picture of one game, finished or not, with `src/domain/pictures/friend-picture.ts`. It has the cover, state, stars, time, day, percentages and a count of achievements, and the message typed for it. Never add words from the journal, or names of achievements and playthroughs: they can give the story away. `friendLeavesOut` in settings says what stays off, for every game. `layOut` gives it the height it needs.

Pictures to share use `PictureWindow` and `useDrawing`, and hold one Svg without another Svg inside.
