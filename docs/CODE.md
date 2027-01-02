# How the code is put together

A map for anyone who opens this code for the first time. You don't need to read it all. Read [the idea](#the-idea), follow [the trip of a note](#the-trip-of-a-note) once, and look the rest up when you need it. When something is wrong, go to [when something breaks](#when-something-breaks).

## The idea

The code is in layers, like an onion. A file may use its own layer and the ones further in, never one further out.

| From the inside out | What is in it | What it doesn't know |
|---|---|---|
| `src/config` | The app's name, the names of the tabs, one switch | Anything |
| `src/domain` | **The rules.** What a note is, when a game counts as finished, how a recap is made | That there is a phone, a screen or a database |
| `src/theme` | Colors, fonts, sizes and how much room there is | What is shown |
| `src/storage` | **The journal.** The only place with SQL | Who asks |
| `src/state` | **The link.** Gives screens the journal, keeps them up to date, and talks to the phone: files, voices, microphone | How a page looks |
| `src/components` | **The parts** pages are built from: buttons, boxes, lists, the bookcase | Which page they are on, mostly |
| `src/app` | **The pages.** One file for each | |

Why bother? Because it says where to look. A wrong number is a rule, so it is in `domain`. Something that didn't save is in `storage`. Something that looks odd is in `components` or `theme`. And the rules can be tested in a moment, without a phone.

`tests/structure.test.ts` fails when a file breaks this, or when two files need each other in a circle.

Each of these folders has a `README.md` that says why it is apart, how it is built and where to start reading: [domain](../src/domain/README.md), [theme](../src/theme/README.md), [storage](../src/storage/README.md), [state](../src/state/README.md), [components](../src/components/README.md), [app](../src/app/README.md).

### The thinking behind it

Five ideas decide where things go. Whoever knows them can guess the rest.

1. **Everything has one home.** A color, a rule, a word or a way to save is written down once. Change it there and it changes everywhere. If you find yourself changing the same thing in two files, one of them shouldn't have it.
2. **What changes together is kept together.** Folders are about a subject, such as maps, and not about a kind of code, such as "helpers". Work on maps then mostly stays in the folders called `maps`.
3. **What must not break is furthest in.** People's notes and the rules about them are in the middle, and know nothing of pages. A new look or a whole new page can't damage them.
4. **Nobody has to be told.** A save says "something changed", and whoever shows something looks again. If pages had to tell each other, every new page would mean changes in the old ones, and forgetting one would be a bug.
5. **The same job is done the same way.** That is worth more than doing it a little better in one place. Who has read one form has read them all.

Beside `src`:

| Folder | What is in it |
|---|---|
| `modules` | [What only a phone can do](../modules/README.md). Swift code, for what only the iPhone can do, and Kotlin beside it for Android. The app has to work without each of them |
| `plugins` | Changes the Xcode project while the app is built, so it includes the widget, the share sheet and the voices |
| `pokka` | The library in Rust that runs Reaper and the other voices of Pokka. A Mac builds it before the app |
| `server` | The small web service that looks games up |
| `sync` | The small web service that brings the journal to the player's other devices. [SYNC.md](SYNC.md) explains it |
| `tests` | Tests. Most have the name of what they test |
| `scripts` | Made fonts, sounds and lists that are in the app, and checks for a build. Run by hand |
| `tools` | Things that aren't part of the app, such as the list maker for Steam |
| `patches` | Small repairs to packages by others, put in by `npm ci` |
| `assets` | Fonts, sounds, pictures and word lists |

## The trip of a note

You tap **+ Note**, write "Weird door" and tap **Save**. These seven stops are marked in the code. Search all files for `Trip of a note` to walk along.

1. **The form.** `src/components/journal/entry-form.tsx` gathers what is on the page.
2. **The page.** `src/app/game/[id]/write.tsx` decides what Save means here: a new note, or a changed one.
3. **The journal.** `insert` in `src/storage/entries.ts` writes a row in the table `entries`.
4. **The rules.** Before that, `parseEntryDetails` in `src/domain/journal/entry.ts` refuses an empty note or one that is too long.
5. **The save.** `src/storage/database.ts` makes all of it stick, or none of it, and then tells everyone who listens.
6. **The link.** `src/state/journal-query.ts` was listening. It asks every open page's questions again.
7. **The list.** `src/components/journal/entries.tsx` gets a longer list and draws one more line.

No page ever tells another one that something changed. A page says what it wants to know, and stop 6 keeps the answer fresh. Nearly everything in the app goes this way.

## Where to find things

**A page.** The address is the path. `/game/12/recap` is `src/app/game/[id]/recap.tsx`. `[id]` stands for any game, and a folder in round brackets isn't part of the address.

**Words on the screen.** Search all files for them. They are written right where they are shown.

**A rule or a part.** The folders have the names of what they are about:

| `src/domain` | |
|---|---|
| `basics` | Days, sounds, dots, putting lists in order and other things with nothing about games in them |
| `games` | Games, play states, ratings, playthroughs, years, layouts |
| `shelves` | The bookcase, boxes, consoles and the stand |
| `journal` | Notes, to-dos, counters, mysteries, spoilers, search, Deleted |
| `sessions` | The timer, stopping points, the recap |
| `world` | Characters, places, and who knows who |
| `maps` | Drawing, floors, fog, and reading a map from a picture |
| `pictures` | Photos, pictures to share, and reading names from a screen |
| `sketch` | Drawings in notes: ink, rubbing out, neat lines and what part of the sheet is seen |
| `writing` | Markdown, Notepad mode, scripts, voice memos |
| `listen` | What is read aloud, and how words sound |
| `files` | Excel, Obsidian, and what other apps share |
| `sync` | Putting two versions of a record together, and the code for another device |
| `app` | The pixel player, the tour, the widget, privacy |

| `src/components` | |
|---|---|
| `ui` | Small parts used everywhere: text, buttons, menus, Undo |
| `page` | What pages are made of: screens, forms, boxes, windows |
| `tabs` | The main tabs and the strip beside the clock |
| `touch` | Holding, dragging, movement and the trash bin |
| `writing` | Text boxes, the bar over the keyboard, showing Markdown |
| `bookcase`, `library` | Home: the box of a game, and everything around it. `library/drag` moves games |
| `game` | A game's page: banner, tabs, details, timeline |
| `journal`, `session` | Notes, to-dos and tabs. The timer, goals and recap |
| `focus` | Focus Mode, for beside the TV |
| `maps`, `people-board`, `pictures` | Maps, the board, covers and photos |
| `sketch` | The page to draw on, and drawings in notes |
| `notepad`, `read`, `listen`, `scripts` | Notepad mode, reading one thing, hearing it, scripts |
| `options`, `player`, `sharing`, `sync`, `tour` | What the names say |

In `src/state`, `records.ts` has a hook for each thing in the journal and `preferences.ts` one for each setting. `files`, `listen` and `pictures` talk to the phone, and `sync` to the server.

In `src/storage` there is one file for each subject, all built the same way. Read `entries.ts` or the shorter `links.ts` first.

## The one way

For jobs that come up again and again there is one tool. Use it, also when it would be quick to write your own: it knows the odd cases that were found the hard way.

| To do this | Use | Where it is |
|---|---|---|
| Read something from the journal | `useGame`, `useEntries` and the others, or `useJournalQuery` | `state/records.ts`, `state/journal-query.ts` |
| Read or change a setting | A hook from `preferences.ts`, and `useSwitchSetting` | `state/preferences.ts`, `components/ui` |
| Save from a form, with "Saving" and what went wrong | `useSave` | `components/page/form-screen.tsx` |
| Say why something can't be saved | `ValidationError`, or `GoneError` when it was deleted meanwhile. Any other error shows "try again" | `domain/basics/errors.ts` |
| Do something slow on a page, such as making a file | `useAsyncAction` | `components/page` |
| Offer Undo | `useUndo` | `components/ui/undo.tsx` |
| Say a day in words, such as "Yesterday" | `describeDay` with `useToday`, or the words stay when the app is left open overnight | `domain/basics/dates.ts`, `state/today.ts` |
| Share a file | `placeToShare`, then `dropSoon` | `state/files/shared-file.ts` |
| Keep what is being typed | `useDraft`, and `useCancel` for the Cancel button | `state/drafts.ts`, `components/page` |
| Ask before something hidden shows | `useRevealed` and `HiddenGate` | `state/records.ts`, `components/journal/spoilers.tsx` |
| Leave a page | `leavePage`, or `leaveToGame` for the pages of a game | `components/page/leave-page.ts` |
| Move boxes or lines by holding them | `useArranging` | `components/touch` |
| Find out where a finger is | `fingerAt` | `components/touch/fingers.ts` |
| Keep a number between two others | `clamp` | `domain/basics/clamp.ts` |
| Work something out once for each key | `onceFor` | `domain/basics/once.ts` |
| Tell others that something outside of React changed | `Listeners` | `domain/basics/listeners.ts` |
| Write to the database | `Database.transaction` | `storage/database.ts` |
| Ask only for the open playthrough | `inCurrentRun` | `storage/run-sql.ts` |

## How to change things

**A color.** `src/theme/palettes.ts`.

**A word.** Search for it, change it, and run the tests. Some tests look for words on the screen, so they may need the new one too.

**One more of something**, such as a category of notes, an outline for scripts, a layout or a reason to pick a game. These are lists in `src/domain`, and a new line there is usually all it takes.

**Something new to remember about a note, a game or anything else:**

1. Add a step at the end of the list in `src/storage/migrations.ts` that adds the column. Never change an older step: phones have run it already.
2. Add it to the type and the rules in `src/domain`.
3. Read and write it in its file in `src/storage`.
4. Show it in `src/components`.
5. If the player may want to hide it, or find it by searching, add it to `hidden.ts` and `search.ts`. A whole new table goes into the backup list too, and the tests will say so.
6. If the player writes it, name it under `words` in `sync-tables.ts`, so two versions of it are never lost. The tests ask for that too.

**A new page.** A new file in `src/app`. Build it from `Screen`, `Panel` and the other parts in `src/components/page`. If it slides up or opens in another way, add a line in `src/app/_layout.tsx`.

Then run `npm run format` and `npm run check`. Before changing one part of the app, look at its page in [docs/code](code). It says what Mitch decided there and which mistakes were made before.

## When something breaks

**First, what kind of wrong is it?**

| What you see | Where to look |
|---|---|
| A wrong number, state, date or sentence | The rule in `src/domain`. Search for a word from the screen to find who shows it, and follow the import inward |
| "That didn't save", or it is gone after opening the app again | The file of that subject in `src/storage` |
| It saved, but the page shows the old thing until it is opened again | The question isn't asked again. Is it a `useJournalQuery`? Does it have a `key`, though the answer depends on the time? |
| A page stays empty | Its `if (!…) return <Screen />` is still waiting. One of those answers never comes, or stays `undefined` |
| It looks wrong on one theme only | A color or distance that isn't from `src/theme` |
| It looks wrong on one screen size only | `src/theme/layout.ts`, or a width with a number of its own |
| It works in the browser and not on the phone, or the other way around | A file with a twin that ends in `.web.ts`, or a folder in `modules` |
| The app doesn't open at all | `src/storage/journal.ts` and the newest step in `migrations.ts`. **Don't delete the app: the journal is in it** |

**Then, step by step:**

1. **Make it happen again.** Write down the taps. Something that can be repeated is half solved.
2. **Look at what changed last.** On GitHub, open the file and tap History. A bug that is new today is mostly in what is new since yesterday.
3. **Read the comment over the function**, and the page about that part in [docs/code](code). What looks odd may be there because of another bug.
4. **Write a test that fails.** Look for the test file with the name of the part and copy the example closest to yours. `npx jest tests/links` runs only the files with that in their name.
5. **Fix it as far in as you can.** A wrong number is best fixed in the rule and not on the page that shows it, or the next page has it wrong too.
6. **`npm run check`.** It says what else depended on it.

**If a change made things worse,** nothing is lost. Every pull request on GitHub has a Revert button, which takes exactly that change back. Only a step in `migrations.ts` that has been on a phone can't be taken back that way: add a new step that puts it right.

**What the checks mean when they complain**

| Check | What it is saying |
|---|---|
| Prettier | Only the shape. `npm run format` fixes it |
| Types | A value isn't what the code around it expects. The first message is often the real one, and the others follow from it |
| Linter | A mistake that is easy to make, such as something that is never used |
| `structure.test.ts` | A file uses something further out than itself. Move the part that both need further in |
| `every-page.test.tsx` | A page fails to open with a full journal. The name of the page is in the message |
| `random-player.test.ts` | Doing things in some odd order broke Undo, the backup or hiding. It prints a seed, and `FIRST_SEED=<that number> SEEDS=1` in front of the command does the same again |

## Habits

- **A file starts with what it is for.** A comment over a function says what the name can't. A comment inside says why, never what.
- **Saved words never change**, such as `beaten` or `todo`. They are in people's journals. What is shown for them can change.
- **`null` means "we don't know"** or "there is none". `undefined` means "still loading".
- **Deleting only marks a row**, so Undo always works.
- **Text and hidden parts.** `storage` takes out what the player hid before a page gets it, so a page can't give it away by mistake.
- **`make…`, `to…`, `parse…`, `use…`.** `to…` turns one thing into another. `parse…` checks what was typed and complains in words the player can read. `use…` is a hook: it only works inside a component.
- **A page shows what it was given.** The builds go through the React Compiler, which keeps what a hook or a page worked out until something it uses changes. So use the value `useSyncExternalStore` returns, and never read the same thing again from a variable outside. The clock is outside as well: words about days take `now` from `useToday()`. The tests run the compiled code too, set in `jest.config.js`.

## Words

| Word | What it means |
|---|---|
| Component | A function that gives back a piece of the screen |
| Hook | A function that starts with `use`. It lets a component remember something or stay up to date |
| Props | What a component is given, such as the label of a button |
| Repository | In `storage`: an object with everything that can be done with one kind of record |
| Row, table | The database is a set of tables, much like sheets in Excel. One note is one row |
| Transaction | Several changes that are saved together or not at all |
| Migration | One step that changes the tables of a journal that is on a phone already |
| Type | A description of what a value looks like. It helps the editor find mistakes and is gone when the app runs |
| Worklet | A function that runs beside the rest of the app, so movement stays smooth |
| Matrix | Sixteen numbers that say where a flat picture stands in space and how it is turned |
| Entry | In the code: a note or a to-do |
| Discovery | In the code: a note with a category. The app never says this word |
| Run | In the code: a playthrough |
| Sitting | In the code: one session, from Start session to I'm done. A row in `sessions` is what was written about it |

## Why some files are long

- `cover-scenes.ts` is drawings. Each is one function, and nobody reads them in a row.
- `migrations.ts` is a history and only grows.
- `map-reader.ts` is one long calculation with steps that depend on each other.
- `src/app/(tabs)/index.tsx`, `src/app/game/[id]/index.tsx` and `src/app/game/[id]/map.tsx` are the three pages where most things meet. What could stand alone has moved out of them.
