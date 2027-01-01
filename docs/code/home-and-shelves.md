# Home and the shelves

Read this before changing Home, the bookcase, consoles, dragging games or selecting many. What only the bookcase knows is in `src/domain/shelves` and `src/components/bookcase`.

## Now playing and the Current game shelf

On Home the game in front stands on the Current game shelf (`bookcase/current-game.tsx`), which Mitch wanted in place of a box. The list, the older shelves and sorting by title have the window for it instead (`now-playing.tsx`). `standsHere` on Home says which. Its real shelf keeps a see-through copy (`copyOf`). The window is called Now playing while a session is open, paused or not, and Continue playing otherwise. What should I play? (`/pick`) is a button under Up next there.

Now playing on Home is the running game, then the one picked with Switch game, then the one played or set to Playing last. The pick is `nowPicked` in settings and wins until a game is played or started after it. `nowPlaying` in `src/domain/games/library.ts` decides, for the widget too. On the stand a picked game counts whatever its play state is, and playing from there changes no state. Dropping a game there makes it Playing. A trigger in the journal keeps `state_changed_at`.

## Collections, Up next and priority

Collections, Up next (`queue_position`) and priority are three separate things. A collection shows with its emoji everywhere, drawn by `CollectionMark`, and in the order from `/collections`. More than one copy of a game is more rows in `editions`.

## Dragging games

Games on Home are dragged with the files in `src/components/library/drag`: `game-dragger.ts` decides, `drag-area.tsx` is what a page puts around its parts, and `held-games.tsx` draws. What a drop does on Home is in `home-drops.tsx`. A picture of the game follows the finger, because taking the game off its shelf would lose the touch. Dropping it on its own shelf saves `libraryOrder` in settings and sorts by Custom, Mitch's name for it. On another shelf it changes the play state, or lines it up in Up next. VoiceOver has the moves as actions.

## The top of Home

The top has Search, + Game and View, and nothing else. View (`view-menu.tsx`) has everything about how the games are shown: covers or a list, Show, Sort, Select games and Notepad mode. When only some games are listed and no name of a bookcase says so, a button on the page does, and a tap on it shows all again. Under where the player left off is the guide read last (`LastGuide`), once one was opened.

## Selecting many games

Select games, in the View menu of Home, picks many games, in `selecting.tsx`. Show and Sort come onto the page meanwhile. In the bookcase a selected game has one soft white glow in every theme (`isLit`), and nothing else glows, which Mitch chose. `shelfGlow` in settings, off by default, brings the colors of the play states back there. `coverGlow` is for the list and the older shelves. While `Selecting` is set around them, `useSelecting` in `GameCard` and `GameRow` says so: a tap picks.

In the bookcase everything stays where it is and gets a box to tick, and a ticked game takes all of them along as soon as the finger moves, which Mitch asked for: `selected` on `GameSpot`, `among` in `lift` and `onDropMany` and `manyToBin` on Home. They land one after another, one Undo takes all of it back, and the ticks are cleared. In the list and with Simple nothing is held or dragged then.

`src/storage/many-games.ts` changes all of them in one transaction and returns its own Undo, which only touches what it changed. It notes changes of play state as `file`, and leaves Finished on empty, because tidying up isn't playing. Only one picked game counts as changed by hand. `ManyMenu` mirrors the menu of a held game, so what is added there that makes sense for many goes in both.

## The bookcase

Home's shelves are a bookcase, `game-bookshelf.tsx`, unless `shelfLook` in settings is `simple`, which draws the older shelves. The list never shows one. `src/domain/shelves/bookcase.ts` knows nothing about games: it has the boxes, how they turn, where each stands (`toSlots`), stacks, dividers, and the gap for a held one (`planDrop`). A box is three flat views, each placed with a `matrix`, because React Native has no shared 3D space, so a resting box costs little.

Only a turning or held one moves, on the UI thread, in `moving-box.tsx`. A function made inside a worklet there closes the app on iOS, because the React Compiler moves it out, and neither tests nor the browser show that: give it a place of its own with `'worklet'`, and run the simulator checks "Bookcase" and "Bookcases" after a change. Mitch chose boards of one height, also under a closed shelf, stacks of three at most, and no tape on the signs.

Each sign covers the board's dark lower line, which the heading draws (`SignHeading`), so all of them touch the wood. How a game stands is its `pose` in `placements`. `games.spine` is the player's own picture for the spine, a picture code like the cover, and one cut from the cover follows a new cover.

A tap holds the box up in front of the shelves (`up-close.tsx`, `held-box-controls.tsx`, `up-close-box.tsx`): a finger turns it and it stays that way, a tap opens it and another shuts it, also a tap on the game inside, because Mitch opened games by accident when that one played them, and two quick taps play at once. Under it are Play and Flip it (Mitch chose that name over Summary). Turning never counts as a tap, because Mitch ran into that.

Flip it, or two taps on the shelf, turns it until its back fills the page (`bookcase/box-back.tsx`), and Mitch wants that to feel like holding the back of a game up to your face, never like a menu. Its ⋯ has only what isn't printed there (`openFromBack` in `game-menu.tsx`), because Mitch took the back for the menu already. The list has no back, so its ⋯ has everything. What is on the back is drawn a frame later, so the box moves at once. Once it is at rest it is laid flat (`laidFlat`), inside views with a size, because VoiceOver found nothing on it before.

Everything on it lines up, because Mitch wants its boxes even: the cover is always as high as the facts beside it, and the play state, the lists and the buttons are one row of equal squares. It has to look printed, not like a form: headings are plain blocks (`PrintedHeading`), square because Mitch wanted that, the facts are a table, and photos stand straight with a white edge. Under what scrolls only a thin black strip stays (`bottom-strip.tsx`), with the logo, a made-up age rating, a catalog number, warnings, a seal and the bar code in one row. Its words come from `small-print.ts`, are the same for a game every time, and never need anything to be known about the game, because Mitch found the strip blank. What has no room there is left out whole. Mitch asked for that, because the facts took a third of the box. They are in a box right beside the cover (`art` and `facts`), as launchers have it, so nobody has to scroll for them. What the game is about comes before the goals, which Mitch asked for: on a narrow back it is a box as wide as the cover, with the goals beside it as wide as the facts, and a tap opens it across the page. With large text it always takes the whole width. The cover is always there, the player's own photos come after all of that, and + Photo is beside + Goal. How much is done is only in the box at 100%, because a bar says it before that. The scroll ends in black (`Dither` breaks the color up into it), with the joke of the console as the last line. Kept black under that too, so nothing shows when it is pulled further up. Its large button is a raised square with a play sign that goes to the game's page and starts no timer. The goals and Start session are on it too. Everything on it takes the colors of the cover, through `boxTheme` in `box-colors.ts`. From 640 points on it has a quick note, the stars and two settings, and below that a button for the note.

Where there is no stand, playing makes it a case that clicks open and grows into the game's page: `src/domain/shelves/opening-case.ts` has the movement and the pieces, `bookcase/opening-case.tsx` draws them, and `casing` in `up-close.tsx` says where it is. The box stays out behind the page, and the case shuts once Home is in sight again, so Back ends on the back of the box.

Mitch picked the speed, the wait and the thickness. iOS sorts what overlaps by depth, so every piece goes through `atOneDepth`. A page that was opened this way has `from=box` and has the same Back as any page, in the strip where there is one: Mitch didn't want a large one under the page. A shut case shows nothing of its inside (`isInSight`), and `aroundBooklet` has the order in which the pieces and the booklet are drawn. With Reduce Motion there is no case.

A game turns with a swipe across it once it is the chosen one: cover, spine, lying down, and back with a swipe the other way. The round arrow that did this is gone, because Mitch found that it jumped around. A small turn with a streak (`turn-hint.tsx`) shows the swipe the first three times a game is set down, or every time or never, which is in Options, Shelves. Only the shelf is kept from sliding for that finger, so the page still scrolls. A swipe that lays the game on a stack draws it anew under the finger, so `leftPage` lets the shelf go. More on the back and an action for VoiceOver turn it too, so nothing is only a swipe. Selected games have `TurnPicked`, beside the names. A hold picks up after 0.26 s: the box grows, pops with one small shake, and never opens a menu. Let go without moving, it is the chosen one (`useChosen`): only one, and gone with a tap on anything else.

While one is carried a second finger does the rest, in `other-finger.ts`: up and down scrolls the page, sideways slides the shelf under that finger, a tap turns the game, and so do both fingers going around each other like on a knob. Mitch asked for the scrolling and wanted no swipes that turn while holding. A finger is told from the other by its `identifier`, never by its place in the list. The held box hangs back as the shelves go by (`passing`), and never lands anywhere else because of it.

Every movement can be interrupted and no tap waits for one. A held box is exactly where the finger is, without a spring: only its swing and the games behind it follow. `landingForce` says how hard one lands, and many landing at once give one buzz. After Undo a game travels back to its shelf by itself: `useBeforeUndo` has the dragger look where each box is first, and `settle` finds the ones on another shelf (`trips`).

The top one of a stack can start a new stack to its right (`apart` in `placements`). While a game is held the page scrolls only once its box touches the edge (`edgePull`), as Mitch asked, and the shelf under it slides sideways the same way. The shelf a game was put on stays where it is on the screen, also when the one above it goes away (`keepPlace`). What scrolls by itself while something is held goes through `SteadyScroll`, because iOS says where a list is only later.

Another shelf takes a box at once. It used to wait 0.4 s while a sign filled up, against dropping games on the wrong shelf, but Mitch found the wait annoying and chose Undo instead. So everything on Home that offers Undo is also a step in `home-history.tsx`, and the row of names has Undo and Redo at its end once there is something to take back. Give `again` to `offer` to make a step that can be done again. The steps are forgotten when the journal changes from elsewhere, because they wouldn't fit any more. `tests/random-home.test.tsx` moves games in random order, takes everything back and does it again: run more of it with `SEEDS=40` after changing `home-moves.tsx`. The play states a game had are under the choices of its play state (`StateHistory`).

While one box is carried two spots hang under the names (`DropSpots`): its console plays it, and the back of its box flips it. They go by where the box is, not the finger (`spotUnder`), because Mitch laid the box over the console and it didn't take it. A quarter of either has to cover the other, and it stays until less than 15% does. Match neighbors in Options, Shelves is off at first: with it a held game turns to stand like the two it is between.

Up close, Put back is in the spot of Back on the other pages, on the box, its open case and its back, because Mitch asked for the way out to stay in one place. On iPhone Duo it is the end of the strip. Pulling down from above the box, or on its back at the top of the page, puts it back too, and a swipe across the back goes to the next box. The disc or cartridge of an open box can be pulled out, and Play becomes the slot it goes in (`pulled-game.tsx`).

Let go over the name of another bookcase, a game is added there and stays where it is (`named` in `game-dragger.ts`). At an end of that row the names slide by (`slideNames`), and one that has the game already says so. A gap has to be meant by a few points (`sticky`), a shelf slides once the box has been away from its edge, and a finger that is slowly beginning to swipe picks nothing up (`whenStill`).

There is one lively look, which Mitch chose over a calm one beside it: `cozy` in an old journal counts as it. Nothing may stick out over a divider. The box about the year is above the shelves there, under the Current game. Favorites and each collection are bookcases too: `BookcaseNames` is the row of names that stays on top, which Mitch chose, and `visit` on Home changes the filter and remembers where each one was. In those the bin takes a game out and never deletes it.

## Platforms

A platform is picked in `PlatformField`, from `platformGroups` in `platform.ts`, and one that isn't there can be typed. Only a system with a line in `box-kinds.ts` goes on that list, which a test checks. Compare two with `isSamePlatform`, because PS2 and PlayStation 2 are the same one.

## The box of each console

Each game stands in the box its console had. `src/domain/shelves/box-kinds.ts` has 14 kinds in millimeters, and which system gets which. Ask `sizeOfBox` (`bookcase/packaging.ts`) for a size, never `boxSize`, which is only the everyday case. In `bookcase.ts` a box brings its own `size`, and `up` on a seat says how high it lies. The made-up names, slogans and gags are Mitch's idea and list, in `src/domain/shelves/console-names.ts`.

How each front is laid out is a line in `bookcase/front-layouts.ts`, and the logos are in `assets/console-logos.json`, baked by `scripts/console-logos`: `logos.mjs` is the source, `bake.py` turns its letters into shapes. Rules: draw everything from scratch, never trace or alter a real logo, lettering or box, nothing lies on the cover but the stars, and the real system stays readable on the front and the back.

`hasConsoleJokes` in `src/config/console-names.ts` takes all of it out at once, because the names still need a trademark check before the app is sold, and `consoleJokes` in settings is the player's switch. Without a joke a box has the colors of its cover. A game without a system says PP, never PC.

## The parody consoles

The parody consoles for the game being played are Mitch's idea too: one file each in `assets/consoles`, dots drawn from scratch, read only for the one that shows. `consoleArtOf` in `console-art.ts` gives none with the jokes off, and everything has to work without one. A system that was never drawn gets a generic one (`any.json`), because Mitch saw a monitor standing alone. The drawing takes whatever the box of that system holds. What happens once after a console goes on is `then` in its file: the PS2 burns out, and the cat that sleeps on the PS4 is blown off the screen (`fly-away.tsx`). It has to be over before the page opens, so its length is that of the frames. `stand.ts` lays out the wooden stand, console, wires and monitor in dots of whole pixels, and `bookcase/stand.tsx` draws them.

`into-console.ts` has the one clock by which the box opens over the console and the game goes in, about 0.6 s, and `bookcase/into-console.tsx` runs it. With Reduce Motion it is there at once. `GameAhead` reads what the page shows while the box is still moving, and keeps the answers, so the page opens filled in: a new query on a game's page belongs there too.

`useConsolePlay` in `console-play.tsx` is the one way in: the page scrolls to the stand, the game goes in, the console's switch goes on, and the game's page grows out of the monitor (`PageFromMonitor`). Back is the same in reverse and ends on the stand, and the shelves glide back to where they were. A tap skips it. Where there is no stand, such as in Favorites or a collection, the box opens as a case instead.

## Shelves and play states

Library shelves are one per play state. In the bookcase the back wall has a little of the state's color, and none in One-Bit, Phosphor, Ninety-Eight and Blue Disk, because Mitch didn't want it to mess with the themes. The icon of Playing is a controller, so it isn't taken for a play button. The glow is `theme.status` in `palettes.ts` and the one exception to no gradients. The game page shows a Banner, Backdrop or Both, set in Options.

Under a cover are the short system from `shortPlatform` and the year, such as PS2 - 1995, and only the year where both don't fit. The rating is a `CoverRating` on the cover.

## The list

Home's list (`GameRow`) has a little cover, the state with its icon, the system, year and percentage, and then stars, time and the last day played, always in the same places. Its box has the color of the play state, which Mitch asked for, and follows the glow switch.
