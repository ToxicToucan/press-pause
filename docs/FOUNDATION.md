# One base for more than games

28 December 2026. The owner wants Press Pause to stay a game app, and its code and journal to be a base that a later app for books, films and other things on a shelf can be built on. That app isn't being built yet. This page says what is shared, how shelves are stored, and what was left out on purpose.

"Base" means the code and the journal inside the app. There is no server and no account behind it.

## Rules

1. **One code, one journal format.** A second app comes from this repository, with its own bundle ID and its own journal. It uses the same list in `src/storage/migrations.ts`, so numbers never split and it can open a Press Pause backup. The backup format has no app name in it for that reason.
2. **A thing on a shelf is a row in `games`.** The name is history. Everything written about it points there with `game_id`, whatever kind it is. Renaming the table would touch every query and every backup and give the player nothing.
3. **`games.kind` says what sort of thing it is.** `src/domain/games/kinds.ts` has the kinds this app knows, and that is only `game`. A kind it doesn't know shows as a game and keeps its own kind in the journal and in backups.
4. **States have the same saved IDs for every kind.** Only the words change. A book that is `playing` would say Reading, and `beaten` would say Finished. Ask `stateOf(game)` for the words when there is a game at hand, and use `playStates` only for lists that are about games anyway.
5. **What is about games stays apart.** In `src/domain`, only the files named in `tests/foundation.test.ts` may know what a game is. Notes, Markdown, links, pictures, maps, people, counters, ratings, recaps, reading aloud and spoilers don't, and the test fails when that changes. Think twice before adding a name to its list.
6. **The code that draws shelves takes an item**, not a game: an ID, a title, a picture, colors, two short facts and a pose.

## How shelves are stored

| What | Where | Notes |
|---|---|---|
| Which games are on a shelf | play state, `queue_position`, `favorite`, `collection_games` | Never anywhere else. A game can be on many shelves and stays one game with one journal |
| A shelf the player fills | `collections`, with `emoji` and `position` | Collections without a position come last, by name |
| How a game stands | `placements`: `shelf`, `game_id`, `pose`, `position` | Only looks. No row is a cover in the usual order, so a library nobody arranged has none |
| A picture on the spine | `games.spine` | Beside `cover` and `banner`, because it is the same on every shelf |
| Order on a collection | `placements.position` | What was added since comes first |
| Order on play states | `libraryOrder` in settings | It also sorts the list by Custom |
| Order of Up next | `library_entries.queue_position` | |

`shelf` is a filter of the library, as in `LibraryFilter`: `playing`, `favorites`, `upNext`, or `in:` and the ID of a collection. A row stays when a game leaves its shelf, so it stands the same way when it comes back or when that is undone. It goes with Delete forever.

Moving a game to the shelf of a play state changes its state. Putting it on a collection only adds it there. A shelf that fills itself, such as one for a system, never takes a game that is dropped on it.

Stacks, leaning, dividers and the shape of a case are worked out from what is there and never saved.

## Shapes agreed for later

A table that has shipped can't be edited, so none of these exists until the step that needs it. Adding a column or a table then costs one migration and changes nothing for journals without it.

- **More than one bookcase.** `bookcases` with an ID, a name and a position, and a `bookcase_id` on `collections`. Nothing means the first one, which has the play states and no row.
- **Shelves that fill themselves.** A `rule` on `collections`, as JSON, such as one for a system, a genre or a year. With a rule, `collection_games` isn't read.
- **Decorations and empty spots.** A table of their own, with a shelf, a kind and a position that counts together with `placements`. On play states their IDs go into `libraryOrder`, which skips IDs it doesn't know.
- **Another look for a case, or another cover for it.** Both belong to a copy, in `editions`.
- **A second kind.** An entry in `kinds.ts`, then what is different about it: its words, its tabs, the shape on the shelf, and whether something finished is kept or thrown away. Its own details get a table of their own instead of more columns on `games`.

## Left out on purpose

- **One general table for all media, with the game parts on top.** Rule 2 says why.
- **Details of the player's own choosing for every record, and tags.** Collections already do what tags would for games.
- **Taking the notes out into a package of their own.** Rule 5 keeps them apart well enough while there is one repository.
- **Switches for every label and mark on a cover.** The app picks good defaults.
- **A second list of the achievements, levels and milestones.** Levels and badges are there, and never drop.
