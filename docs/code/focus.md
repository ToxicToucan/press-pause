# Focus Mode

What a player needs while playing, on a phone beside the TV. The page is `src/app/game/[id]/focus.tsx`, its parts are in `src/components/focus`, and its rules are in `src/domain/games/focus.ts`.

## What Mitch decided

- It is called Focus Mode. Controls isn't one of the tabs it starts with, and the text is ordinary to slightly large. The first try had letters twice that size. `large-text.tsx` has the three sizes, where the pixel font is sharp.
- Tabs can be added. Tabs at the end of the row lists what the game has, and a new one gets a name there. It is the game's own tab too.

## Tabs and panes

- `focus_tabs` in `library_entries` has the tabs of a game, such as `goals,guide,item`, or null for the usual four. Goals, Map, Guide, Pinned and Controls are only here. The others are those of the game's page, by the same ids, and draw the same components. At least two stay, because two panes never show the same one.
- `focusRoomFor` in `layout.ts` says whether one pane fits or two, beside each other or stacked. Two are each exactly half of the window, so they meet at the fold of an iPhone Duo. Keep the strip and the edges out of that sum: they are padding inside a pane.
- Picking what the other pane shows swaps the two. The window button makes one fill the page, and folding the phone keeps that one.
- What is open is kept in `last-panes.ts` until the app closes.
- The goal the player is on is a line on top while no pane shows Goals.

## Buttons that leave

- After 15 seconds without a touch, or with a tap on empty space, the tabs and bars leave. The time is in Options, Timer. They stay while a list is open and while VoiceOver is on.
- The tap that brings them back does nothing else. What would take it goes in `Sleeps`.
- What finishes a goal and the arrows of a guide stay, and using them brings nothing back. They go in `Stays`, in `components/touch`.
- A scroll brings nothing back either, or a website would be laid out again in the middle of reading. For the same reason the column at the side keeps its room.
- Messages with Undo show at the top here, so they don't cover Done or the arrows.
- Going back with a swipe works only from the edge, because a finger moves the map everywhere else.

## The rest

- The button for it is on a game's page only while a session is on.
- The screen stays on while it is open, whatever the switch for the timer says.
- + Note goes in the player's own tab or the category that is open. `placeNearHere` fills in the place whose pin is near "you are here", on the same floor.
- Left out: dimming the screen, one step of a guide at a time, reading aloud, and pinning a note right after writing it.
