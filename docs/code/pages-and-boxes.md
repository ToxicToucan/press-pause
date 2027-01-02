# Pages, boxes and touch

Read this before making a page or changing how boxes, menus, dragging, messages, sounds or settings work. New pages reuse what is here instead of building their own.

## Boxes and moving them

Boxes on the game page sit in `Box`. As on the Home Screen, a held one grows: moving the finger drags it at once, and holding still opens its menu, in `arrange.tsx`. "Move boxes" there makes them all wobble until Done. A box under the finger stays mounted while it is shut (`keeps` on `Collapsible`), or the touch is lost. A swipe to the left on a title bar pulls the box aside and shows its `menu`, in `slide-over.tsx`.

As on the Home Screen, a tap anywhere else ends the moving and presses nothing, through `TapAwayView`, for tabs too. Everything that can be reordered moves this way, which Mitch asked for: hold, it grows, drag, a gap opens and the others slide aside. `useArranging` with a `ArrangeSlot` for each does it, and `library/drag` for games on Home. The gap is only a transform, from `makeRoom` and `makeCardRoom` in `boxes.ts`, inside the view that is measured.

Nothing trades places before the finger lets go, or the box would be remounted and lose the touch, and what was dropped waits in the gap until `order` changes, so nothing jumps. On a wide game page Goals, Recap and Journal are on the left and the rest on the right (`sideOf`), until the player drags one across, which is saved with it. Closed ones are in `closedBoxes`, by names such as `game.photos`. Every action behind a hold needs a VoiceOver action too, on the title bar for boxes. Rows inside use `useHold`, or holding one opens the row.

## The buttons on a title bar

Title bars have minimize and maximize, in `window-buttons.tsx`. Minimize is `closedBoxes`, and so is a tap on the bar. Two taps maximize. The X on a game's page puts a box in More, with Undo and no warning, and a plus on a box opened from there keeps it on the page. Maximize is never saved: `FullWindow` grows the window over the page, which stays mounted behind it, so nothing may count on being there only once.

Now playing on Home is a window like the others, `home.now` and `home.now.hidden` in `closedBoxes`. The room left under the boxes of a page goes to one window that has a use for it: the last with a large text box (`fills` on its `Field`), or else the last with a long list (`list` on its `Panel` says how many). A tab of a game counts as one with any number of things in it (`fills` on its `Panel`), because Mitch missed that on a tab with one note.

`PageEnd` in `page-end.tsx` picks it. Settings, short lists and short forms keep their own size, because Mitch finds giant boxes strange. The views around such a window have to be able to grow. Pages end with `usePageBottom`, as much room as at the sides, and never add the bottom safe area to that. Closed shelves are `library.<state>` in `closedBoxes`. Things that open and shut use `Collapsible`.

Movement on the way uses react-native-reanimated, which tests replace with `tests/reanimated.ts`.

## The trash bin

Dragging never deletes anything, because Mitch found it too easy to do by accident. The trash bin is a switch in Look and feel, off by default (`trashBin` in settings), and `Bin.follow` is the one place that asks for it. So everything the bin does needs a button or a menu that does it too. With the switch on, a bin peeks out of the bottom left corner while something is dragged, tilted, in `trash-bin.tsx`.

It comes up and opens as the finger gets close, and only then says what it does. It does what removing already does for that thing, and says so: Delete, Hide, Turn off, Take out or Take off. A page has one `Bin`, drawn by one `TrashBin`. `Screen` and `FullWindow` have theirs for `useReorderLines`, and `useArranging` takes `toBin`, which gives null for what can't be removed.

Something picked up right beside it has to leave it once before it counts, and nothing scrolls while the finger is over it. A message with Undo is out of sight meanwhile (`useHideMessage`). What goes in always gets an Undo, and a button that does the same. Pages that slide up cover the messages with Undo, so the form of a to-do has its own line for it.

## Shakes, pops and buzzes

Shakes, pops and buzzes are in `src/components/touch/motion.tsx` and `src/state/haptics.ts`. Every new hold uses `useShakeThenHold`, except things that can be moved, which grow. They follow Reduce Motion, and the buzz has its own switch in Options. Mitch wants haptics on everything handled: next to each `play` for a lift, a gap, a turn, a drop or the bin there is a `buzz`, and a gap or a turn gets the lightest (`pickFields`). So does choosing one of several, and each day that clicks by on the sideways timeline. Undo gets a `tick`. Buttons that only open something stay still.

## Sounds

Sounds are `play(kind)` in `src/state/sounds.ts`, for handling things. Mitch likes short, soft recordings of real things, and found made-up, long or hissing ones bad. Only the tick and the trash bin's thump are from `scripts/sounds.py`, the rest are cut from recordings that are CC0, in `THIRD-PARTY.md`. The case has three, in `caseSounds`, and the player picks one in Look and feel (`caseSound` in settings).

Soft and Crisp are Mitch's own recordings, and Mitch made Soft the default. A new one needs its files, and in `clickIn` where the click is in them. A new or changed sound goes in the app only after Mitch has heard and liked it. `modules/soft-sounds` plays them as system sounds, which are quiet in silent mode and leave the audio session to Listen and the microphone. Never use expo-audio for them. Listen calls `hushSounds` while it reads.

## When the keyboard opens by itself

Only a new note, a new game, search and text on a map open the keyboard by themselves. In every other form it would cover the choices.

## Messages with Undo

Messages with Undo sit at the bottom, where Mitch wants them. One that says something was saved or moved gets `open`, so a tap on its words goes there, with the same > as a `LinkRow`. After a delete it never does. `useMessageHeight` says how much they hide, and every page adds that to its end so it can scroll clear.

## Lists to pick a game from

A list to pick one game from is `GameList`, which has a box to find it in once `isLargeLibrary` says so. `findGames` in `library.ts` and `search.ts` both match without signs, through `bare`. A box that narrows down a list gets `finds` on its `Field`, which keeps the first results above the keys and gives it an X that stays while there are words in it. Never draw a whole library at once: a list starts short and grows with `useShowMore`. In the row over the words of a text box, `BackToWords` hands the keys back after a pick.

## Questions before something large

A question that has to be answered before something large happens, such as restoring a backup, is a `PopUp` (`pop-up.tsx`): its buttons are always in sight, and a tap beside it does nothing. It is drawn in its page and is no `Modal`, because iOS may not open one while a file picker goes away.

## Closing what came up

A tap beside a `Menu` closes it, and so does pulling it down. The large writing box goes back down with a pull on its arrow. Both use `usePullDown` in `motion.tsx`, which lets buttons and anything that is dragged inside go first. It also takes a touch between the buttons from the start, because iOS gives such a touch to nobody later on. A menu that is taller than the screen scrolls instead. A `PopUp` stays, because its question needs an answer.

## Sheets that hold still

iOS pulls a sheet down even when a swipe can't close it, and takes the touch from what is dragged on it. `StillSheet` (`modules/still-sheet`) stops that. `Screen` has it while something is held. Put it on any other page of a sheet where a finger drags something.

## Options

Options has four boxes: Settings, Your games, Backup and files, and Help. A setting goes on one of the pages behind Settings (`/look`, `/timer`, `/writing`, `/lock`), never on Options itself, and its row there names it. `/writing` leads on to Listen's voice, voice memos, scripts and the album, and `/other-apps` under Backup and files to Excel and Obsidian. A new page belongs behind one of these before it gets a row of its own. Its boxes are a `BoxPage` (`box-page.tsx`), which gives any page the boxes of a game's page without a way to hide one. Their order is `optionBoxes` in settings. Switches that are on or off save with `useSwitchSetting`.

## Dragging tabs

Holding a tab on a game's page lets the tabs be dragged, in `game-tabs.tsx` with `useArranging`. The X on one deletes the player's own tab and only turns off a built-in one. The order is `library_entries.tab_order`, read by `toTabOrder`. "Move to..." in an entry's menu uses `filingsFor` in `note-categories.ts` and `entries.file`, which changes only where it is filed.

## What is on a game’s page, and what is in More

Mitch wants what is used most in front and the rest nested, with nothing taken out of the app. So a game's page has Goals, Recap, Guides, Journal, Maps and Photos, and one box More (`more-box.tsx`) with a line for each of the others, which says what is in it. A tap opens that box over the page. Which ones are used most is a guess, not measured.

- More takes the place of hiding. Not shown always means "a line in More", so nothing is ever out of reach, and there is no button for hidden boxes.
- What is empty waits. Maps and Photos stay in More until something is in them (`waits`, written `~maps`). Putting one on the page by hand ends that. Tabs work the same way: a new game has Journal and Notes, and the others come once they have something or are started on the page behind Tabs. `canFileIn` still offers those that fit the genre for filing, such as after a voice memo.
- The timeline has a page and no box, so More always has its line.

A new part goes in `src/domain/games/sections.ts` and starts in More, unless it is for something the player does nearly every time. The arrangement is for all games (`gameSections` in settings) or one (`library_entries.sections`). `sections.ts` also knows the arrangements the app had before there was More, and reads those as what took their place. One the player made by hand stays as it was, with its empty boxes.

The three dots on a game are a short list too: Share, Look of this page, and Playthroughs and copies each lead to a second one.

## Layouts

A layout sets up a game's page: which boxes show, their order, and the tabs it starts with. `src/domain/games/layouts.ts` has them all, and a new one is an entry there. Mitch wants only Simple and Full in sight, with the others behind More layouts. A game keeps no name of its layout, only what it changed (`sections`, `tabs`, `tab_order`, `starting_tabs`), and `layoutOf` compares. So write those together with `games.setLook`.

Full leaves all of them empty. Every layout only says what is in front, in `fronts`, and the rest is in More. New games get `startingLayout` in `add` in `src/storage/games.ts`, also from Excel and Steam. The player's own are in the setting `ownLayouts`, found by name. A layout never shuts a box, because `closedBoxes` is for every game.

## Buttons that can't be used yet

`disabled` is for while something is being saved. What the player still has to do goes in `why`, one short sentence such as "Give it a name first.". `Button` is then off and says it under itself, and to VoiceOver. `SaveBelow`, `save` of `FormScreen` and `save` of `WritingRow` take it too. Where there is no room for a line, `onWhy` gets it with a tap. With two buttons under each other only the first one says it. What is off looks flat with a dashed edge (`keyOff`), never faint.
