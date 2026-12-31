# Notes, to-dos and writing

Read this before changing notes, to-dos, text boxes, Notepad mode, scripts or anything the player reads and writes.

## Places and people

Places are a tree in `places`. Typed text such as "Castle > East Hall" finds or makes them. People and groups are both rows in `people`, and leaving a group closes the membership instead of deleting it.

Places and items can have other names, as people do: `aliases` on `places` and `entries`. Whatever finds something by its name has to look at them too, and they are hidden together with the name.

## Categories of notes

Codes, Items, Mysteries, Powers and Puzzles are groups of `discovery_type`, listed in `src/domain/journal/note-categories.ts`. Add a section there. A note in none of them is in General (`general`, once called Misc), a box on the Notes tab and no tab of its own. Links and saved choices may still say `misc`, and `tabFor` reads them. Filing a new note as a place or character makes one of those instead. Each is a tab on the game's page.

`src/domain/games/tabs.ts` has the order, which genre starts with which, and the player's choices in `library_entries.tabs`. They sit in the clock strip, or in a row that stays on top. The design is in `src/components/game/game-tabs.tsx`.

## Steps and reminders

A step of a to-do is an entry with a `parent_id`, one level deep, in the order of `position`. Lists inside a page that can be reordered use `useReorderLines` in `page-scroll.ts`, which keeps that page still. A reminder at a count fires once, keeps `reached_at` so it never repeats, and adds a pinned to-do. `putBack` undoes all of it.

## What a mystery needs

What a discovery needs, its stage, clues and solution are columns on `entries`, read by `src/domain/journal/clues.ts`. Linked items use `entry_discoveries`. A theory is always labeled as one, also in the recap and out loud. A clue of the kind `tried` is what the player did that didn't work.

## The player’s own tabs

Tabs the player makes are rows in `own_tabs`, and an entry in one has a `tab_id`. Their emoji are drawn from `assets/pixel-emoji`, in the theme's color.

## Amounts of an item

An item can have an amount: `count` on its entry, without a target. A row shows it as ×3, and only the item's own page has the buttons that change it.

## Try it here

"Try it here" is a box on items, powers and codes, and on finished to-dos and solved notes, with the locked doors and open notes whose Needs shares a word with their name. What was done has to have every word of the Needs, unless that says something has to happen first, such as "After I beat the priest". One word is enough then. `src/domain/journal/try-here.ts` matches and `try-here.tsx` shows it. It only suggests: it never opens, solves or links anything. The X saves a row in `not_here`. Come back to uses the same matches for "You may have what it needs" and "Still looking".

Each way to write something down or finish it says so in its message, with `withSpots` in `may-help.ts`. A new way to add a note has to ask it too. Notepad mode doesn't, because it saves while the player is still typing.

## Game notes

Each game has one page of free writing, `library_entries.notes`, in the Game notes box on the Notes tab. Only the mode is called Notepad. General is the box under it, and `noteBoxes` in settings keeps their order. `notes-page.tsx` saves every letter with `setNotes`, which tells no screen, and always reads it fresh. `gameOpens` in settings picks the tab games start on.

## To-dos of every game

To-dos (`/to-dos`, a button at the top of Quick add) has the open to-dos of every game, three for each game being played. Mitch's worry was a list that feels like chores, so it never shows a total, and nothing moves up when one is ticked until the page is opened again: `firstTodos` and `splitTodos` in `src/domain/games/todos.ts`. Games that wait are in one shut box, and beaten and dropped ones are left out.

A row of notes or to-dos slides under a finger (`swipe-row.tsx`): to the right ticks it, to the left shows Edit, Pin and Delete. All of that is in its menu too. A swipe that begins at the left edge of the screen goes back a page and never moves a row.

## Days

Days are typed any way in `DayField` and read by `readDay` in `day-words.ts`. `parseDay` stays strict, because spreadsheets use it.

## Markdown

What the player writes is Markdown, kept as typed. `src/domain/writing/markdown.ts` reads it, and everything that shows, says or exports words goes through it: `MarkdownText` for a page, `toWords` for plain words, `titleOf` for a name. `[[Name]]` finds a character, place or note of the same game with `findTarget`, never one with a hidden name, and `text-links.ts` takes links along when something gets a new name. A code is always shown as typed.

## The text box that formats

`modules/note-editor` is the text box that formats while typing, in Swift and in Kotlin, because React Native's own can't. JavaScript decides the looks in `looksOf` (`src/domain/writing/markdown-edit.ts`) and the box only draws them, each answer with the version of the text it is for. It is missing in Expo Go, tests and the browser, where `NoteEditor` is a plain box.

Never change letters or looks under a word that is being typed, or the keyboard loses track of it: that is why bold stays bold after a space (`withoutFlashing`). After a change there, run the simulator checks "Notepad", "Notes page" and "Closing the keyboard".

## Large text boxes

A large text box (`fills`, or five lines and more) opens over its page when it is tapped, in `writing-sheet.tsx`. Mitch chose all of it. It slides up from its place, a strip of the page stays in sight on top, and it ends at the keys, or at the end of the screen without them. Only the small arrow on top and a tap on the page behind bring it down, never scrolling or selecting. The box on the page stays mounted and keeps the words.

It is a `FullWindowOverlay`, so nothing in it may open a `Modal` or `Menu`: `WritingRow` opens its lists in place. A `Field` says what it holds with `writes` (`page`, `code` or `plain`), and which page of Notepad mode has the same words with `page`.

## The bar over the keys

The bar over the keys is `FormatBar`, the same in that box and in Notepad mode. The switch stays at its left end and the arrow at its right end, and the rest slides, with one button always cut off to show that. The arrow there only closes the keyboard, because Mitch finds anything else confusing. The speaker reads what is written, or what is selected, and the bar turns into the controls of Listen.

## From a text box to Notepad mode

The switch in the bar lends the box to Notepad mode, in `notepad/lent-text-box.ts`. The form stays open underneath and gets each letter, so nothing is stored twice and a note that isn't saved yet can go there too. App mode leads back to the same box with the cursor in the same spot. Mitch wants the keyboard as fast as possible: `useShowKeyboard` asks for it on the tap, before the box is drawn, and keeps it up while one box makes way for the next (`KeyHolder.swift`).

Call it for every tap that is about to show a `NoteEditor`.

## Small text boxes

Small boxes stay in their place. With more than one line they have the same arrow at the right side while typing, which only closes the keyboard, and one line has Done on the keyboard instead. The microphone is on the left of every box at all times, which Mitch asked for. The arrow is in `RiseWithKeyboard`, which waits until the keyboard is there and then slides it up from under the edge, never over anything, as Mitch asked.

Shown sooner, it moves along while the page changes size and seems to fall.

## Staying above the keys

Every small box scrolls its page until it is above the keys, with `useAboveKeyboard` in `above-keyboard.tsx`, because iOS only does that when the page could scroll before they came. A box that narrows down a list has `finds`, and a line that answers what is typed goes in `note`, or the keys cover them. Use `AboveKeyboard` there instead of `KeyboardAvoidingView` for a page that ends at the keys: on a page that slides up, React Native's own leaves out how far down that starts.

A new `modal` page gets this from `_layout.tsx`. The simulator check "Typing on every page" looks at all of it.

## Talking instead of typing

Talking instead of typing is in `Field`, so new text boxes have it. `src/state/dictation.ts` runs one microphone at a time with expo-speech-recognition, always with `requiresOnDeviceRecognition`. Never fall back to sending sound away, and keep no recording. Import its types only: its code stops Expo Go, which has no microphone here. Tests mock `src/state/microphone.ts`.

On a PC, `src/state/microphone.web.ts` takes the place of the phone's. The page has the microphone, and `desktop/app/src/hearing.rs` types up the sound with whisper.cpp. That needs one download, in Options, Writing and listening, which the first click on a microphone also offers. The names of the game are given along, so they are spelled right. It is the small English model, because a larger one takes four times as long beside a game.

## Voice memos

`/memo` asks which game unless it is known, listens, and lets the player tap a kind after talking. Leaving with words in it files them as a note in the Journal. Saving waits for `finishTalking`, or the last word is lost. `startMemo` opens it for a game. Shortcuts open it as `gamejournal://memo?kind=mystery`, so never rename the scheme, the page or the kinds in `src/domain/writing/memo.ts`. It is a plain link and not an App Intent, because expo-app-intents is still alpha.

## Reading what was written

A tap on anything the player wrote opens it to read, never the form, because Mitch couldn't read or hear a long note. `openRead` in `game-routes.ts` opens `/game/[id]/read`, `/unfiled` is the same for a note without a game, and characters and places have their own pages. Listen and Edit are the `ReadBar` at the top of all of them, which stays in sight while scrolling.

`src/domain/writing/reading.ts` cuts the text into lines, keeping every letter, and makes what is shown and what is said from one list, without the hidden parts. `ReadRecord` shows those only after Show once. `writeEntry` is for new things and for Edit. New kinds of text get a page there, and Listen and Edit in the menu behind a hold. `useReadAloud` in `read-aloud.tsx` is shared with the Listen page and goes quiet when its page is left.

Until someone listens there is only a small speaker, `ListenButton`, because Mitch wants the room for the words. It then turns into `SmallControls`: five seconds back, pause, five forward, Stop and the speed, always together in one row, at the bottom in Notepad mode. Only the Listen page has the large `PlayButtons`. The lock screen has back, pause and forward too. `src/domain/listen/skip.ts` has the math.

A downloaded voice jumps in its own sound, and `voice-player.ts` keeps the last two minutes of it. The phone's voice gives no sound, so its letters stand for seconds, and it learns how fast it talks. A tap on a line still goes there, and Mitch likes that. In Notepad mode it types instead when nothing is read.

## Notepad mode

Notepad mode (`/notepad`) is the same journal as folders and pages, and stores nothing of its own. A game is a folder, its tabs are the folders in it, and a note is a page. `src/domain/writing/notepad.ts` has the folders and what a link can go to, `src/storage/notepad-pages.ts` saves each letter without telling the screens until `settle`, and `src/components/notepad` draws it.

One switch at the top right of Home and of each game leads there, and back from the same corner, in the same game. The folders stay beside the page from 640 points on and slide over it below that. A swipe from left to right shows them and never leaves, which Mitch asked for: `drawer.tsx` has it, and only from the edge while writing, because a finger in the words moves the cursor.

Lines in the folders are held and dragged through `tree-drag.tsx`, and `landingAt` in `notepad.ts` says what can go where. The order in a folder is `position` on the entry, 0 for a new one, which comes first. Lists in the app that show one folder follow it with `byHand`, and nothing else does. Keep it to few buttons, and keep one note to one page: Mitch may later want the notes to live as files in an Obsidian vault.

## Sharing words as a file

What the player wrote leaves the app as a `SharedDocument`, in `src/domain/writing/document.ts`: a name, a title and sections of Markdown, which it writes as Markdown, plain text or the page a PDF is printed from. `ShareAs` (`share-as.tsx`) is the one menu for that, with PDF, Text and Markdown, and `shareDocument` makes the file with expo-print and opens the share sheet. New kinds of text make a document and use that menu.

Make it from the record as it was saved, never from what Show once reveals, and null when its name is hidden (`staysInApp`). Everything typed goes through `safe` before it is HTML.

## Scripts

Scripts for a review or a video essay are for those who turn them on in Options, Scripts (`scripts` in settings). Then every game has a Script tab, whose scripts belong to the game and not to a playthrough. A game can have several: the one with the highest `opened` shows, and names, Rename and the way between them only appear from the second one on.

`scripts.find` gives that one, or the one that holds the part it is asked for, with the notes in its parts and those that wait, which all of them share. `script_parts` are pages of Markdown written in Notepad mode, and `script_notes` only point at what was written while playing, so a note is never copied and leaving the script never deletes it. `src/domain/writing/script.ts` has the kinds, the ideas for parts, the time it takes to say, and the file to share.

A kind is an outline: names for parts, each with a question for its empty page. A new one is a line there, without a migration. One with `isPoints` is to talk freely from, so it counts points and never shows a time. With the switch off nothing shows a script, in search and Obsidian too, but backups keep it. `findWhole` is the only way to hidden parts, for one file after the player ticks Hidden spoilers, and that tick is never saved. The app never writes or suggests a sentence.
