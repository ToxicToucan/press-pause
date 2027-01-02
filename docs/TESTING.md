# Testing Press Pause

## Does it work?

The owner's copies have a page with what was never confirmed on a real iPhone: Options, Does it work?. The list is in `src/domain/app/try-out.ts`. Take a line out once Mitch says that it works, and mark the task in the brief.

## Automatic checks

`npm run check` runs the type check, the linter and the tests. The storage tests use real SQLite files in a temporary folder, so they cover restarts, upgrades and failed saves.

## Two different meanings of "offline"

Expo Go is a shell. It downloads the app from your PC each time the app starts, so a cold start in airplane mode fails in Expo Go even when the app itself is fine. That is a limit of this way of testing, not of the app.

| Check | In Expo Go now | In our own build later |
|---|---|---|
| Notes survive closing and reopening the app, PC reachable | Yes | Yes |
| Adding and reading with no connection, app already open | Yes | Yes |
| Cold start in airplane mode | **Cannot be tested** | Yes, the code is inside the app |

Record a cold start in airplane mode only against our own build, never against Expo Go. M0-09 asks for the demo in airplane mode: in Expo Go, open the app first, then turn airplane mode on, and list the cold start as still to check.

## Where the journal lives

In Expo Go, the journal belongs to this phone, this project's `slug` and this PC. Any of these starts an empty journal:

- deleting Expo Go from the phone
- running the project from a different PC, or deleting the `.expo` folder in your Windows user folder
- changing `slug` in `app.json`

The last two hide the old journal rather than erase it. Treat M0 notes as test notes until basic backup (M1-69) exists.

## The sideloaded app

The IPA is the app on its own. It needs no PC and no Expo Go, and it is unsigned, so a sideloading tool has to sign it with your Apple ID or certificate when it installs.

- Install a new build over the old one. Deleting the app deletes the journal, so save a backup file first.
- Keep using the same tool and the same Apple ID or certificate. A different one can count as a different app, with an empty journal.
- Its journal is separate from the one in Expo Go.
- With a free Apple ID, Apple makes apps stop opening after 7 days until the tool refreshes them. The journal stays.

This build is the one to use for the cold start check: turn on airplane mode, turn off Wi-Fi, swipe the app away and open it again.

## iPhone checks

### Build 74, changes after build 71

1. Tap a box's title bar on a game's page. It closes, and another tap opens it. Two quick taps fill the page with it, and two more put it back. One tap shouldn't feel slow.
2. Tap the X on a box. It goes at once, and the message offers Undo. The button at the end of the page shows it again, with a plus that keeps it.
3. The line in Minimize sits in the middle of its button. No tap on Minimize or Maximize hides the box by mistake, also on the closed Duo.
4. Swipe a message such as "Deleted a note" to the left, right or down. It goes. The small X on it does the same, and left alone it goes after 6 seconds.
5. Hold a title bar, then Move boxes in its menu. Every box shuts and wobbles. Drag one: a gap opens where it lands and the others slide aside. Let go, and Undo puts it back.
6. While they wobble, drag others, hide one with the X, bring it back with the plus, then tap Done. Scrolling with a quick swipe moves no box.
7. On a game's page, Details moves and hides like the others. On the open Duo, a box dragged below Details goes to the right column.
8. Swipe left on a title bar. The box slides over, and its options are underneath: Listen for Recap, + Photo ways and Select for Photos, and so on. Swiping right, or tapping the bar, puts it back, and on a game it doesn't go back to the Library.
9. Options, Backup has "Copies on this phone". After this update there is one from before it or from today. Tap one, and it says what restoring would change. Make a copy now adds one, and there are never more than five.
10. Swiping sideways on Home, Notes and Options doesn't change the page. A right swipe on a game still goes back.

### M0-01 and M0-02

1. Open the app from the QR code. The amber pause mark and "Pick up where you left off." appear.
2. Add two games.
3. Swipe the app away, open it again from Expo Go. Both games are still there.
4. With the app open, turn on airplane mode and turn off Wi-Fi. Add a third game. It saves.
5. Turn the connection back on, close and reopen. All three games are there.
6. In Options, open Look and feel, then Colors and try a few themes. Close and reopen, and the one you picked is still in use.
7. Turn the phone sideways while adding a game. The text you typed stays.

### M0-03 to M0-07

1. Install the new build over the old one. Your games are all still there.
2. Open a game and swipe right to go back. (Swiping between Home, Library and More was taken out after build 71.)
3. Open a game, tap + Note, type a line, tap Save. It shows on the game page.
4. Open it, pick Mystery and save. Tap Solved, then Undo.
5. Open the note, tap "Make a to-do from this" and save one. Finish the to-do. The note stays open.
6. Write a long note. The keyboard never covers the line you are typing.
7. Delete a game, then Undo. Delete it again and bring it back from Options, Deleted.
8. Swipe the app away and open it. Everything is as you left it.
9. Fold or unfold the phone while typing a note. The text stays.

### M0-08 and M0-09

1. Open a game, tap I'm done, write where you are and save.
2. Start another one, type a few words, then swipe the app away without saving. Open the page again. The words are still there.
3. Tap "Recap" from Home. Your stopping point, open to-dos and unresolved discoveries are listed.
4. Tap a line. It opens where you wrote it.
5. Finish the to-do. It leaves the recap.
6. Turn on airplane mode, turn off Wi-Fi, swipe the app away and open it. Everything above still works.

### M1-25, the beta gate

These are the parts of cases A to F that only a phone can show. Everything else in them runs in `tests/scenarios.test.tsx`.

1. Install build 27 over build 21. Your games, notes, photos and play time are all still there.
2. Turn on airplane mode, turn off Wi-Fi, swipe the app away and open it. Add a game, write a to-do that counts, and end a session with a note.
3. Swipe it away and open it again. All of it is there.
4. Save a backup file to Files, add a game, then restore the file. The added game is gone and the photos still show.
5. Open a game's cover page and tap Camera. Say no. The app says where to turn it on, and everything else still works.

### Build 40, changes after build 30

1. In Options, open Look and feel, then Colors and turn on Match cover (in builds up to 69 it was under Game page). Open a few games with real box art. Each page takes its cover's colors, and everything is easy to read. Note any game whose colors look wrong.
2. Hold the banner of one game and pick Theme. Only that game goes back.
3. Hold a box on one of its rows or buttons, on a game's page. The box's menu opens, and the row's own page doesn't.
4. Hold a note or a photo. It shakes for a moment, the phone buzzes lightly, and the menu opens. A box or a cover on a shelf grows first. Tick a goal: its box pops. Press any button: it goes in.
5. Tap Start session and I'm done. Each gives a double buzz.
6. In Options, under Look and feel, turn Buzz on taps and holds off. Nothing buzzes anymore. In the iPhone's settings, turn on Reduce Motion. Nothing shakes or pops anymore.
7. With a Premium voice downloaded on the iPhone, open the voice settings. The voice is in the list as a better one.
8. Give a game a square cover, such as a PlayStation case. The whole picture shows, with a blurred copy above and below. Tap Change picture, then "Fit, move or zoom", and switch between Fit and Fill. Scroll a full Library: it stays smooth.
9. The battery at the side no longer touches the Journal tab.
10. Tap the small line at the end of a box's title bar: only the bar stays. The arrow opens it again. Close the app: it is remembered.
11. Tap the small square. The box fills the page, and the same button puts it back at the same place. Try it with a session on, and with large text.
12. In Library, close Playing with the button at the end of its line. Open it again.
13. On a game's page, tap Back at the bottom of the strip with the clock. The banner has no Back of its own there. On an iPhone without the strip it is a small arrow in the banner, and moves to the start of the tabs as the page scrolls. It stays there while the page scrolls. From a box that fills the page it goes back to the page first.
14. Tap I'm done. There are two even buttons. Tap No notes. The recap says you played a bit, and your last "Next" is still there. Listen says both.
15. Home, Quick add, Player and Options have icons and look like a game's tabs. On an iPhone with the clock on top they run along the bottom. Search, Inbox and Listen also have Back in the strip. On iPhone Duo they sit right under the clock, with Last game on its own below Options, about one button lower. The bottom of the strip is only for Back: on Quick add and Options it goes to Home, and on Home it is there only while something is open. Tap a game there, then Flip it, and tap Back in the strip: the box goes back to its shelf. With Favorites or a collection open, Back leads to All games, and a window that fills the page gets small again. Fold or unfold the phone in between. On plain Home it is empty, and nothing else in the strip moves. Notepad mode has Back there too, one page back after a link and otherwise out of Notepad. Last game opens the game and tab you left, and isn't there before you have opened a game.
16. End another with Session notes. It asks what happened and what's next. Add a place, save, and end one more: it asks for the place right away. Keep playing on the first page starts the timer again.

### Build 74, a picture for a friend

1. On a beaten game, scroll to Progress and rating and tap Send to a friend. The picture says Finished! and has the cover, the title, your stars, the time, the day and the percentages. Things you never filled in are not on it, and have no switch.
2. Type a message. It shows on the picture as you type. Turn Stars off: they leave the picture, and stay off when you open another game.
3. Tap Share and send it to yourself in Messages. The cover is on it, it is sharp, in the same pixel letters, and has no white edges.
4. Hold a game you are still playing and tap Share. It says Now playing.
5. Turn on Hide how far I am for a game. Its percentages are not on the picture.

### Build 71, changes after build 69

1. In Options, open Look and feel, then Colors. Match cover is at the top, above the themes, and is set the way you left it. Turn it off and on, and look at a game.
2. Your sample game from before offers a newer one, on its page and in Options. Add it. The old one stays, named "old sample".
3. In the new one, look at Characters and its board, the maps under Maps, Notes, Recipes and Achievements. Tap First playthrough to see the second one.
4. Tap Show me around on its page. Each step opens the tab it talks about. At the end, tap Delete it, then Undo.
5. Press buttons, chips and pickers in Midnight, Beige and Cereal Lane. They stand up from the page and drop when pressed. Nothing overlaps the button beside it.
6. Under Colors, pick Poster. It has thick lines and bright colors. Look at Home, a game and its board.

### Build 69, changes after build 55

Save a full backup first. The relationship board has its own list below, under M3-35.

1. Open a game's Notes and write until the page is longer than the screen. The line you are writing stays above the keyboard, with the phone folded and unfolded.
2. Open a game, go back and open it again. The page is filled in at once, with no blank moment.
3. Tick a to-do. The tick shows at once, and the line stays a moment before it moves away.
4. Open a menu and pick something that opens a page, such as More under Details, then Change picture. The page opens.
5. Tap the tab you are already on, then the clock. Both go back to the top of the page.
6. Give stars, tick to-dos and use a counter. The small buzzes feel right and aren't too many. Turn Buzz on taps and holds off in Options, Look and feel: there are none.
7. Make a voice memo, tap Save and say another, and talk again. Both are kept.
8. In Options, under Look and feel, Colors, pick Cereal Lane. Look at Home and a game's page.
9. Look at the app's icon with the phone in light and in dark mode. If it stays the light one, hold the Home Screen, tap Edit, Customize, then Dark or Automatic.

### Build 55, changes after build 40

Save a full backup first.

1. Open a game and tap Notes. Write a few lines, swipe the app away and open it again. All of it is there, with no Save button.
2. In Options, open Look and feel, then Game page and pick Notes under Opens on. Games now start on that page.
3. Start a timer in the Clock app and come back. The clock and battery move down the strip, and the tabs move down with them. Stop the timer: they move back.
4. Tap Listen and put on headphones: pause and skip with their buttons. Take them off while it reads: it pauses and nothing comes out of the speaker.
5. Call the phone while it reads. It pauses, and stays paused after the call until you tap Go on.
6. In Options, tap What should I play? and then Pick for me. It names a game you haven't started, put on hold, lined up or want to replay, and says why. Pick another gives a different one.
7. In Options, tap Your year, and pick All time. The hours match the ones on the games' own pages. Pick a year: it shows the months.
8. On Your year, tap Look back. Leave a game out and turn the time off: the picture changes at once. Tap Share and save it to Photos. It is sharp, in the same pixel letters, and shows nothing else. Your choices are still there when you come back.
9. On a game's page, tap + Thoughts, write a line and save. Write another one later. Both stay, and the review doesn't change. Tap one to read it, then Edit to change its day or delete it.
10. Under Change, tap Rate parts of it. Add Music and a name of your own, and give both stars. On another game, that name is offered.
11. On a game with two or more to-dos, Progress and rating says how far they are together. Finish one and it goes up.
12. In Options, open Lock and privacy, Privacy, and then About, Credits. Tap a name in Credits: its license opens under it.

### Build 30, changes after build 27

Build 27 was seen on Mitch's iPhone Duo on 2026-12-23: tabs start below the clock and fit, and pixel text, Midnight, a banner photo, the timer and Recap look right. These came after it.

1. Tap Start session. The button turns into the timer: the running time in the theme's main color, with a pause icon in a small circle on its corner, with I'm done and the microphone beside it.
2. Go to Notes. A bar at the bottom has the game and its time. Tap it to go back, or tap its pause sign.
3. Tap the timer anywhere. The time stops, the button goes plain and the circle shows a play icon. Tap it again and the time goes on. Hold it to correct the time, or tap the time under the game's title. A game with no time yet has Add under Details instead. With large text the timer gets a line of its own. There, −1, +1, −5 and +5 min move the session by minutes, playing or paused. Save, then Undo puts it back.
4. Goals for this session are at the top of the Journal box. Tick one, and add one with + Goal.
5. Tap the small shape in the banner to change the status. Find wiki is in Details, by the cover.
6. Hold the banner. Tap Move picture, drag it, pinch it, then Done. Hold it again for Reset position. Only a photo can be moved.
7. Move, collapse and hide a box on a game's page. What you take off is a line in More, the last box.
8. On Home, open Pinned, tap ... on something in it and tap Unpin. It stays in the game.
9. Hold a photo in Photos, tick another and delete both. Undo. They are still in the iPhone's Photos app.
10. Tap Tabs, then + New tab. Give it a name and an emoji. It takes the color of the theme. Save a note in it.
11. Turn silent mode off and Airplane Mode on. On Home, tap Listen. The phone reads where you stopped, what's next and a goal, and marks the sentence it is on.
12. Tap Pause, then Go on. It starts that sentence again. Try Full recap, To-dos and Discoveries. Tap a sentence to open where you wrote it.
13. Hide a to-do's total, then listen to To-dos. The total isn't said.
14. With music on, tap Listen. Note whether the music gets quieter, stops or keeps going.
15. On the Listen page, tap Voice and names beside the speed. Tap a few voices to hear them. Type a name it gets wrong and how to say it. The name in your notes stays the same.
16. Open a discovery, such as a locked door. Under What you know, pick where it stands, write what it needs, link an item and add a theory. The item now says what it's for. Tick the door as resolved, then open it and write how it turned out. The theory is still there.
17. Unfold the phone sideways and open a game. Your library is on the left. Tap another game, then fold and unfold. The same game, tab and place on the page are still there. Hide puts the list away and Show list brings it back.

### Changes after build 21

1. Hold a game in the Library. Change its status, and it moves to that shelf. Tap Undo.
2. Home shows where you left off under the game. Tap it to open the full recap.
3. Tap the status shape on Home or on a game's page to change it.
4. On a game's page, tap through the tabs. On a closed iPhone Duo they sit under the clock. Unfold it and they become a row under the title that stays on top as you scroll. Journal comes back where you left it.
5. Tap + Checklist and + Counter. Each opens ready to fill in.
6. On a game's page, Recap sits right above Journal with your last note in one line. Tap it to open it. Older sessions are at the end. Leave the page and come back, and it is still open. "Arrange this page" can move or hide it.
7. On a game's page, open Goals, type a goal and tick a to-do. Tap Start session. The timer is on.
8. Pause the session, close the app, come back later and tap Unpause. It's still the same session, even the next day.
9. Tap I'm done. It says how long you played and lists your goals. Tick one, then tap No notes. The recap says you played a bit, and still has your last "Next".
10. The goal you didn't finish is still in Goals.
11. Start and end one more, but tap Cancel, then Keep playing. The timer goes on.
12. Tap + Discovery, type a code, tap Code and save. A Codes tab appears with it in large letters. Tap Copy and paste it somewhere.
13. Save another discovery as a Puzzle, open Puzzles and tick it. It says solved. Open it and tap Item to move it.
14. Tap + Discovery, type a name, tap Character and save. They are in Characters.
15. Tap the Tabs button at the end. Turn one off and another on. Nothing in a hidden tab is lost, and Journal still lists it.
16. Notes and lists use pixel letters now. Check they are easy enough to read, also with larger text. In Options, under Look and feel, turn on Easy-to-read text to compare.
17. In dark mode the app is Midnight now, a blue-black look. Brown is still under Colors. Hold a cover: its glow gets brighter.

### M1-69

1. In Options, open Backup and restore, tap Save backup file and put it in Files.
2. Add a game, then restore that file. A pop-up lists what is in it, with the buttons always in sight. Tap Back without restoring: a message says the backup isn't restored yet, and Go back to it leads there again. Then restore it. The pop-up says it is done and leads to Home, and the added game is gone.
3. Tap Undo. The added game is back.
4. Pick some other file, such as a photo. The app says it isn't a backup and nothing changes.

### M0-05, M0-10, M1-11 to M1-14

1. Install over the old build. Your games and notes are still there, and any place you had typed is now under Maps.
2. In Library, tap List. Hold a game, or tap its ... button, and delete it. Tap Undo.
3. In Options, tap "Add a sample game" and look around in it.
4. Open Maps. Tap East Hall and resolve something there. It's resolved on the game page too.
5. Open Characters and find Spider Faces by typing "mirelle". Tap + to count a spider.
6. Edit that to-do and set "Out of" to 20. A bar appears. Count to 20. It finishes itself, and Undo brings it back.
7. In your own game, save a discovery with a place such as "Castle > East Hall" and someone new.
8. Tap a star twice for a half. Set a percentage under Change.
9. Save a backup, then remove the sample game from Options. Your own games are untouched.
10. Swipe the app away and open it. Everything is as you left it.

### M1-18, M1-71 and M1-72

1. Open a game. The banner matches its cover. Open the phone upright: the banner runs under the clock and you can still read the time.
2. Start a session, lock the phone for a few minutes, come back. The time is right. Swipe the app away and open it: still right.
3. Tap I'm done. The time is filled in under "More about this session". Save. The total stays the same.
4. Tap the time and put your real hours in Total.
5. Start another game. The first one pauses.
6. Tap the cover in Details, then "Choose". Drag and pinch it, then Save. Undo brings the old picture back.
7. Do the same with "Camera". Say no to the camera once: the app says where to turn it on.
8. Tap "Search web". Hold a picture, tap Copy, tap Done, then "Paste".
9. Under Banner, tap "Move and zoom", then try Narrow, Wide and Widest.
10. Save a backup, restore it. Your photos are still there.

### M1-15 to M1-22, M1-73 and M1-74

1. Install over the old build. Your games, notes, photos and play time are all still there.
2. On Home, scroll down through the shelves and sideways along one. Try Show and Sort. In Options, under Look and feel, turn the glow off and on.
3. In Options, open Look and feel, then Game page and try Backdrop and Both on a game with a photo.
4. Open a game, tap Find wiki, search, copy the address of the page you like, come back and tap "Paste link". One tap opens it from then on.
5. Write a to-do, tap "Add a counter", set 17, add a reminder at 20 with a to-do. Pin it. On Home, count to 20. The to-do appears once. Undo.
6. Write another to-do, tap "Make it a checklist" and add three steps. Tick two.
7. On a game's page, under Status, put it in Up next and in a new collection. Find both under Show on Home.
8. In Quick add, write a line and save it without a game, then tap it and move it to a game. On Home, tap Search and find a word from it.
9. On a character's page, add a photo, open it and tap "Use as their portrait".
10. At the bottom of a game's page, tap "Arrange this page". Hide Characters and move Status to the top. Go back, then show the hidden part.
11. Add a game, type its title and tap "Look it up". Pick one. The cover shows in the list and on the game, and its wiki is under Wiki and links.
12. In the phone's settings, make the text very large. Titles stay whole words on Home and Characters.
13. Save a backup, then restore it. Everything above is still there.

### M1-23

1. Open a character, tap "Hide spoilers", type another name for them and tap Hide. The real name is gone from Characters, from to-dos about them and from Search.
2. Open them and tap "Show once". Go back and open them again: hidden again. Try "Keep showing" too.
3. Hide a to-do that counts. The + button still works, and the total is back when you show it.
4. Hide a photo. The list shows a plain square until you open it.
5. Delete a note, a photo and a character. In Options, open Deleted, restore one, and delete another forever.
6. Tap the three dots at the top of a game's page, then "Share notes" and "PDF", and open the file. Nothing hidden is in it.

### M1-24

1. Save a backup file. Add a game, then choose that file. The page says the added game would go.
2. Replace the journal, then swipe the app away and open it. Under "Before the last restore", tap "Look at it" and bring the added game back.
3. Restore a file with photos in it. They all show.

### M1-24, when things go wrong

Do this only with a journal you can lose. First save a backup of your real journal outside the app, or use another phone. None of it can be tested on the computer: the automated tests put failures in, but they don't close a real iPhone app or fill its storage.

1. **File picker.** In Options, open Backup and tap to choose a file. Note whether it opens, or nothing comes after Open. Then open the same file from the Files app with Share, Press Pause.
2. **Cut off.** Make a journal with about 100 photos, save a backup and change a few notes. Restore the backup and swipe the app away right after tapping Replace. Open it again. The journal is either all old or all new. "Before the last restore" still opens. Do it three times, a little later each time.
3. **Full storage.** Fill the phone until iOS says it is almost full, for example with a long 4K video. Restore again. If it fails, it says so, the journal is as it was, and the older recovery copy still opens.
4. **Full storage while writing.** Type in a new note. If "Not saved yet" shows at the top, free some space. It goes away by itself, and the note is still there after swiping the app away.
5. **Memory with many photos.** Add 100, then 300, then 600 photos to the test journal. Each time, save a backup, note the file's size, and restore it. Write down where the app closes by itself or takes more than a minute. On a Mac, Xcode's Instruments shows the memory. Without one, look in Settings, Privacy & Security, Analytics & Improvements, Analytics Data for a file that starts with "JetsamEvent" at that time.
6. **Drafts.** Start a note, leave it half written, and restore a backup. The words aren't in any other game. Tap Undo, and they are back where they were.

### M1-13, more than one place or discovery

1. Write a to-do with a place, tap "Add another place" and pick one. Tap "Link a discovery" and pick one. The to-do shows on both places' pages.
2. Finish it. The message says the discovery is still open.

### M1-18, clearing out photos

1. In Options, open Photos. Tick two photos, delete them, then Undo.
2. Scroll fast through a Library with your own covers. Pictures appear without stutter.

### M2-26, talking instead of typing

Needs our own build. Expo Go has no microphone buttons.

1. Open a game, tap + Note, then the microphone. Allow it once. Talk, watch the words appear, tap the square, fix a word and save.
2. Turn on airplane mode and do it again. It works the same.
3. Say a character's name that is already in the game. It is spelled your way.
4. Tap in the middle of a note, then the microphone. The words go in there.
5. While it listens, type a letter. It stops, and your letter stays.
6. In Options, open Voice memos. Copy the link and make a shortcut with "Open URLs". Put it on the Action button.
7. With the app closed, press it. Pick a game, talk, then tap a kind. The memo is in that tab.
8. Start a session, press it again. It doesn't ask for the game.
9. Make a second shortcut for one kind, such as Mystery. With a session on, it listens straight away.
10. Play music or the game's sound on the phone, make a memo, and check that the sound comes back.
11. After a memo, tap Listen. The voice is as loud as before.
12. In the Library, hold a game and tap Memo. It listens straight away. Keep talking and tap Mystery without stopping it first. The last word is there too.
13. Do it again, and tap Close or swipe the page down without picking a kind. The memo is in the game's Journal, and Undo takes it out.
14. Say a long memo and tap Character. Your words are under More about it, and it listens for the name. A memo of a few words becomes the name.
15. Tap the microphone on a game's page, and on the bar at the bottom while a session is on.

### M3-94, an arrow that closes the keyboard

1. On Send to a friend, type a message. The microphone is at the left of the box and an arrow at the right. The arrow slides up from under the edge once the keyboard is there. It never falls down.
2. Tap the arrow. The keyboard goes away, the words stay, and the arrow is gone.
3. Type a game's title, then a number such as hours played. The keyboard has Done.
4. With VoiceOver, the arrow says "Close the keyboard".

### M3-100, large text boxes open over the page

1. Open a game's Notes tab and tap in Game notes. The box slides up from its place. A strip of the page stays in sight above it, and the bar sits right on the keys.
2. Type, then swipe the bar sideways. Notepad stays at its left end and the arrow at its right end. Try Undo, H, B, a box and a list.
3. Tap the arrow in the bar. Only the keyboard goes, and the bar moves to the end of the screen, clear of the line there. Tap in the words: the keyboard is back and the cursor is where you tapped.
4. Type more than fits, scroll through it and select a few words. The box never comes down by itself.
5. Tap the small arrow on top. The box slides down into its place with your words in it. Open it again and tap the strip of the page instead.
6. Tap the speaker. It reads what you wrote, and the bar has back, pause, forward and Stop. Select one sentence and tap it again: it reads only that.
7. Tap the microphone and talk. Then type a word: it stops listening.
8. In Quick add, type half a sentence and tap Notepad in the bar. The same words are there with the cursor in the same spot, and the keyboard stays up on the way there and back. Write more and tap App mode. You are back in Quick add with all of it, and nothing was saved yet.
9. In Quick add, pick a game and a kind in the row on top, and save there.
10. Do the same in + Note, + To-do and a character, which slide up themselves.
11. On an iPhone Duo, fold and unfold it while writing. No word is lost, and Back in the strip still works after the box is down.
12. Turn on Reduce Motion. The box is just there. With VoiceOver, the arrow on top says "Back to the page", and nothing of the page behind is read out.

### M2-63, better voices for Listen

Our own build only. Expo Go keeps the phone's voice.

1. Tap Listen for the first time, on Wi-Fi. It asks if you want a better voice. Tap Phonon. It downloads 96 MB, gets itself ready, then starts reading by itself. Note how long that took. If you had Kitten Micro or Kokoro from an older build, they are gone after the update and Listen asks again.
2. Note how long it stays quiet before the first sentence, and if there are gaps between sentences.
3. Tap Voice and names. Under Phonon, tap Test speed. It makes no sound and takes a few seconds. Take a screenshot of what it says.
4. Download Kokoro on the same page, 168 MB. It gets itself ready once: note how long that takes. Tap its Test speed and take the same screenshot. Then listen to a recap with it.
5. Do the same with Pocket, 270 MB. If the download breaks, Download goes on where it stopped. Note if there are gaps, if the app closes, and how warm the phone gets.
6. Try the speakers of each voice. Listen to names from your games, a number such as 17/20, and a sequel such as Final Fantasy VII.
7. While it reads, tap 1×, then 1.5× and 2×. A downloaded voice speeds up at once. The phone's own voice starts the sentence again. It never goes back to the start. Note which speeds are still clear.
8. Turn Airplane Mode on and listen again. It still works.
9. Listen to a long recap. Note if it stops, if the phone gets hot or if the app closes.
10. Tap Remove under one voice. The other one, or the phone's voice, reads the next recap.
11. After listening, use the microphone in a text box. It still types what you say.

### M3-143, Reaper, the lit word and skips

Our own build only.

1. In Options, open the voice for Listen. Tap the speaker beside Reaper to hear a sample, then tap Reaper. It downloads 158 MB. Listen to a recap with it. Note how long it stays quiet first, and if there are gaps.
2. Watch the word that is lit. It keeps to the voice at 1× and at 2×. Do the same with Kokoro, Phonon and the phone's own voice.
3. Pause in the middle of a long line and go on. It starts with the word it stopped at.
4. Pick 15 under Skips. The buttons in the app and on the lock screen go 15 seconds.
5. Star another voice and take one off. Favorites on top changes, also after closing the app.
6. Write a note with "$3.50", "Mar 3", "17/20" and "lvl 12", and listen to it.
7. Play the full recap, or a long note, and keep your hands off. The page moves by itself, so the line that is said stays in sight, and Pause stays on top. Scroll somewhere else with a finger: the page stays there. Scroll back to the lit line: it goes along again.
8. Open a menu, such as the three dots of a game, and pull it down a little: it comes back. Pull it further, or tap beside it: it closes. In a large writing box, pull the small arrow on top down: the box goes back to its page with everything you typed.

### M3-34, multiple playthroughs

Save a full backup first.

1. Open a game with real notes. Under Details, tap Another playthrough, then Start. The journal is empty, and the line under the timer says Replay.
2. Search for something from the first playthrough. Nothing shows.
3. Write a note and add a photo. Tap the line under the timer, then First playthrough and Open this one. Everything from before is there, with the same progress, review and status.
4. Go back to the replay. The new note and photo are there.
5. Tap Start session, then try to open the other playthrough. The app asks you to end the session first.
6. Delete the replay and tap Undo. Delete it again and restore it from Deleted.
7. Open a game with one playthrough. Apart from the button under Details, nothing is different.

### M3-36, maps with pins

1. Open a game, tap Maps, then + Map. Pick a real map screenshot, name it and save. The writing on the map is still readable when you zoom in.
2. Pinch and drag. It follows your fingers without stutter or blur. Tap + and - too.
3. Hold a spot and tap Drop a pin here. The pin form opens. Tap + Something new, type a name and tap Drop the pin. It falls in with a little bounce and a buzz, exactly where you held. Its card opens by itself: tap + Note, write a line and save. The card then says 1 note, and Open shows it. Do the same with a pin for a place. On the closed iPhone Duo the card never covers the pin.
4. Hold another spot and pick something from the list. It has everything you wrote down, sorted by kind. Then hold a pin until it grows, and drag it somewhere else. A trash bin shows meanwhile: drop a pin in it, then Undo. Do the same with your own marker.
5. Tap + Pin. Move the map under the pin and tap Put it here.
6. Tap a pin. Edit opens the form with its name and kind. Try Open, Resolved, Move and Remove, then Undo.
7. Open the place or discovery you pinned. On the map shows its spot. Tap it: the map opens there.
8. Add a second map, such as another floor. Switch between them with the names at the top.
9. Fold and unfold with the map open. Every pin is still on the same spot.
10. Hide the name of a discovery that has a pin. The map shows only the harmless name.
11. Save a full backup and restore it. The maps and pins come back.
12. Turn on VoiceOver. Swipe through the pins, and place one with + Pin.
13. Tap + Map, type or tap a place, then Search web. Google opens with the game, the place and "map". Tap a picture, hold it, tap Copy, close the browser and tap Paste. The name you typed is still there.

### M3-37, drawing maps and fog

1. Open a game without a map or a place. On the Journal tab the Maps box is shut. Open it: a made-up map says No map yet. Tap it, then Draw it.
2. With Rooms, draw a rough box, a circle and an L with your finger. Each becomes a room on the squares. Draw a line from one to another: it becomes a hallway, and the walls open where it goes in.
3. Draw a room over the edge of the sheet. The map gets larger on that side, nothing jumps, and Undo still works. Do it on all four sides, then zoom out.
4. Tap Pen and scribble. The line follows your finger without lag. Move and zoom with two fingers: that draws nothing.
5. Tap Stamps. Put a door, and tap it again for can't get in, locked and open. Put a key, an item, stairs, a chest and a save point. Tap Aa, tap the map and type a few words.
6. Tap Erase and rub over a part of a room, a line and a stamp. Only what you touch goes. Try Undo, then Erase all.
7. Tap Layers. Turn things off and on, then draw on one that is off: it shows again.
8. Close the app in the middle of drawing and open it again. Everything up to the last line is there.
9. Tap Done. Tap a door: its card has the four states. Pick Locked, tap What does it need? and type a key. On the Maps tab the door is under Come back to, and a tap opens the map there.
10. Tap the stairs, then New floor above. A row of floor numbers appears, and the floor below shows through while you draw. Tap Done, and tap the stairs to go down and up. Try All, and draw a room, a door and a pin on each floor. Then make other stairs lead to a New map.
11. Hold an empty spot, then a room, a door and some text. The menu fits what is there. I am here puts your marker. Drag the marker somewhere else.
12. Play and tap I'm done. Mark where I am on the map takes you there and back. The Journal tab's map opens around the marker.
13. Turn the map with the two buttons under the compass. The needle turns along, and pins, doors and text stay upright. Tap the compass: north is up again. Tap it once more, or hold it, to say where north is. Draw a room and drag a pin while the map is turned: both land under your finger.
14. In Options, turn on fog. Rub over the map. Pins, doors and text under the fog show only once you rub there. Pins that were there before you turned it on stay.
15. On a map that is a screenshot, draw over it. In Options try Transparent picture, then Remove picture: the drawing, pins and fog stay. Undo brings the picture back.
16. Hold the map on the Maps tab for its options, and use Erase drawing and Delete map, each with Undo.
17. Fold and unfold while drawing, also on a map that grew. Nothing moves away from its place.
18. Save a full backup and restore it. The larger map, doors, text and stairs come back as they were.

### M3-87, map picture into rooms

1. Add a flat map as a picture, such as a fan map of a dungeon. Open it, tap Options, then Turn picture into rooms.
2. Write down how long "Reading the map" shows. Do it once more and tap Cancel while it shows: you are back at once.
3. The sea, black and the title are already left out, and thin paths have no gaps. Tap a room: it goes away. Tap it again and it is back. Undo tap takes back the last one.
4. Look at the row of colors. There are only a few, and each says what it is. Tap the color of the doors, then Doors: doors appear where the marks were.
5. Tap the color of the upper floor, then Floor 2. Tap the shade where both floors lie over each other, then Floors 1 and 2.
6. Tap Picture and tap a room there. Go back to Rooms: that room changed.
7. Next to Squares, tap Smaller, then Larger. The rooms are read again each time.
8. Tap Save as a new map. It opens beside the first one, which still has its picture and pins. Its floors can be shown one at a time.
9. Tap Draw on the new map and add a door, a key and an item. Erase a wall that is wrong.
10. Do it with a photo of a map on graph paper, taken straight from above. Then try Only my taps on a map that came out badly.

### M3-95, names from a picture of the screen

Use games you own, and don't share the pictures: they belong to their makers.

1. Open a game, then Items, and tap From a picture next to + Item. Take a photo of an item screen on your TV, from straight ahead and close enough that the screen fills the picture.
2. Write down how long it reads. The picture then fills the screen, with a mark on every word that was found. Look for names without a mark, and tap Use all of it. The names and amounts of the screen are under New items, and buttons, headings and numbers of the character are under "other words".
3. Tap the pen on a name that is wrong, correct it and tap Done. Untick one you don't want. Tap Add: they are in Items, in the order of the screen, with the amounts at the side.
4. Tap Undo in the message. All of them are gone again.
5. Do it again and keep them. Then photograph the same screen: everything is under You already have, and nothing is added twice. Use one of the items in the game and photograph it once more: it offers to change the amount.
6. Tap Choose what to read. Drag two boxes, move one, pull a corner of the other, add a third and take it away with its X. Drag down from the top of the page too: the page stays where it is. Zoom in with two fingers and draw a box around one name. Tap Read 3 boxes: only what is inside is ticked, and the rest is under "other words". Remove boxes goes back to the whole picture.
7. Do it with a screenshot from Photos, and with one that was copied. An equipment screen with two lists has the names of both, before you draw a box.
8. Do it from the side and from across the room, and write down when names start to go wrong.
9. Read a list of characters from Characters, places from Maps and skills from Powers.
10. Turn on airplane mode and do it once more. It works the same.

### M3-78, Face ID lock

1. In Options, under Lock and privacy, "Lock with Face ID" is off. On a phone with a fingerprint reader it says Touch ID.
2. Turn it on. The iPhone asks once, and the first time also whether the app may use Face ID.
3. Go to the Home Screen and come back. The locked page shows, then Face ID opens the app where you were. A note you were writing is still there.
4. Open the app switcher from another app. The picture of Press Pause shows the locked page and nothing you wrote.
5. Swipe the app away and open it again. It asks before anything of the journal shows.
6. Cover the camera, or use the wrong finger, until it gives up. The iPhone offers the passcode, and that opens the app. Tap Cancel instead, and Unlock asks again.
7. Leave a menu or a form open, go away and come back. The locked page covers that too.
8. Run the voice memo shortcut. It asks first, and only then listens.
9. Fold or unfold the phone on the locked page. It fills the screen.
10. Turn the lock off. It asks once more.

### M3-76, Excel export and import

Save a full backup first.

1. In Options, open Excel and tap Export to Excel. Save it to Files or send it to your PC. Tapping it on the iPhone shows a preview.
2. Open it in Excel on the PC. It opens without a repair message, and Status has a list to pick from.
3. Change a status, some stars and a review. Add a new game on an empty row. Save it.
4. On the iPhone, change something else about one of those games.
5. Tap Choose a spreadsheet and pick the changed file. The page lists only what you changed in Excel.
6. Tap Bring these games in, then Undo. Do it again and leave it. What you changed on the iPhone in step 4 is still there.
7. Import a list of games from somewhere else, as .xlsx or .csv. Choose the same file again: nothing is added twice.
8. Pick a photo instead. The app says it can't read it, and nothing changes.

### M3-103, games from Steam and Playnite

Save a full backup first. `docs/IMPORT.md` has the steps for both tools.

1. On the PC, run the Steam tool with a wrong key. It says so and closes nicely. Then run it with your own.
2. Export from Playnite. The list opens in Excel with the right letters in names such as Pokémon.
3. Open the list on the iPhone and tap Played. Only those games have a tick. Find one by name and tick it too.
4. Tap Bring these games in. Note how long it takes. Scroll Home and its shelves: nothing stutters.
5. Tap Undo. All of them are gone again.

### M3-35, the relationship board

1. Open a game with at least three characters, go to Characters and tap Connect them on a board, then Everyone.
2. Drag a card. It follows the finger and stays there. Drag the empty space to look around, and pinch to zoom. All shows every card.
3. Drag from the small square under a card to another card. Pick what they are to each other and save. Then make a second one by tapping the square and then a card.
4. Make one that is only a theory, and one that isn't true anymore. They look different from what you know.
5. Tap Undo and Redo a few times. Close the app from the app switcher and open the board again. It looks the same.
6. Open a character. Connections lists the same strings, and changing one there changes the board.
7. Hide a character's name, or a whole connection. The board, the list and Search say nothing about it.
8. Fold and unfold with a card's window open.
9. With VoiceOver on, connect two characters and move a card with the buttons.

### M2-30, custom achievements

1. Open a game and scroll to Progress and rating. Tap + Achievement, name it, pick an icon and save. The page opens on a new Achievements tab.
2. On a closed iPhone Duo, the tab's name fits in the strip under the clock.
3. Tap Earn. The phone buzzes, the icon fills with color and it moves to Earned with today's date. Tap Undo, then Earn again.
4. Tap one to open it, then tap + To-do or counter and link a counter. Its count shows in the list.
5. Finish that counter in Journal. The achievement says Ready to earn and is not earned by itself.
6. Hold an achievement. Earn or Not earned yet, Open and Delete are there. Delete it, then Undo.
7. Tap Tabs and turn Achievements off. The tab and the button in Progress and rating are gone. Turn it on again.
8. Set the phone's text to its largest size. Earn sits below the words and nothing is cut off.
9. Turn on VoiceOver. Every achievement reads its name, notes and how far it is, and More actions opens the menu.

### M3-75 and M3-115, notes in Obsidian

The switch needs the app from TestFlight. iOS may never give a sideloaded one the folder, and the page then says that nothing was changed. The ZIP works in both.

1. In Options, open Obsidian and turn on Keep notes in Obsidian. Pick your vault's own folder, under Obsidian in iCloud Drive or On My iPhone. The page says Your notes are in, with the vault's name.
2. Open Obsidian. There is a Press Pause folder with a Press Pause note in it. Tap a game, then a character. Every link opens a note, and photos show.
3. Something you hid in the app isn't anywhere in the folder. Search the vault for it.
4. Write a line in a character's note in Obsidian and go back to the app. The line is there within a few seconds.
5. Make a new note in a game's Notes folder in Obsidian. It is in that game's Journal in the app.
6. Change one note in both places while the other app is closed: first in Obsidian, then in the app in airplane mode if the vault is in iCloud. Both versions are kept, and the page says so.
7. Rename a place in the app. Its file has the new name. Rename a note in Obsidian. The app has the new name.
8. Delete a note's file in Obsidian. The note is still in the app, and the file comes back. Delete the note in the app, and the file goes.
9. Add a game. Its folder is in the vault.
10. Restart the iPhone, open the app and write something. It still reaches Obsidian without picking the vault again.
11. Turn the switch off. All notes are in the app, and the files stay in the vault.
12. Tap Make a ZIP, send it to your PC and unpack it inside a vault there. Links work, and also when you open the unpacked folder as a vault of its own. On the iPhone, tap Save to Files, pick the Obsidian folder and tap the ZIP in Files.

### M3-79, Report a problem

1. In Options, tap Report a problem. The version and build match the build you installed, and Phone names your iPhone.
2. Type a line, leave the page and come back. The line is still there.
3. Tap Write the email. A new email to presspausejournal@gmail.com opens with your line and what the page shows, and nothing else. Send it: it arrives in that mailbox.
4. Tap Copy it and paste it in Quick add. It is the same text.
5. On an iPhone Duo, unfold it with the page open. The screen size on the page changes and your line stays.

### M3-80 and M3-81, the Island timer and the widget

Leave Remove App Groups off in RyukSign, and don't remove anything under PlugIns. Sign with the same certificate and app identifier as before.

1. Tap Start session and leave the app. The Island shows a play sign and the time. Hold it: the game's name is there. Tap it: the game opens.
2. Go back, tap Press Pause and leave again. The sign is a pause and the time stands still. Unpause, and it goes on from there.
3. Lock the phone. The time is on the Lock Screen without the game's name. In Options, under Timer and widget, turn on Game's name on the Lock Screen and look again.
4. Swipe it off the Lock Screen. It stays away until you pause and unpause.
5. Tap I'm done. It is gone from the Island and the Lock Screen.
6. Try 1 and 2 with the iPhone Duo closed, open and sideways. The time can be read each time.
7. Hold an empty spot on the Home Screen, tap Edit, Add Widget, and find Press Pause. Add the small and the medium one. Both show your current game's picture, the time and what's next in a box. If they only say Open Press Pause, your certificate gives them no shared folder: More, Outside the app says the same.
8. Write a new What's next when you end a session. The widget shows it. Hide it: the widget shows something else.
9. Change the theme. The widget's colors follow.

### Restoring a backup on a sideloaded app

1. In Options, open Backup and restore and tap Save backup file. Pick Save to Files.
2. Open the Files app and find the file. Hold it, tap Share and pick Press Pause. The app opens on what is in the backup, and nothing has changed yet.
3. It says that it matches your journal. Tap Cancel.
4. Do the same with a file from Export to Excel. The app shows what an import would change.
5. Try Choose a backup file too. If nothing happens after Open, the page says how to do it from Files.
6. Only with a journal of more than 250 MB of pictures, such as a test journal: the file ends in `.journalbackup`. Share it to Press Pause in the same way and restore it. All pictures show. Note how long saving and restoring took.

### M3-144 and M3-145, backups that save themselves

1. In Options, open Backup and restore. Under By itself, tap Pick a folder and pick one in iCloud Drive. A file named Press Pause auto with today's date is there a moment later. If nothing comes after Open, the page says so: then it needs the TestFlight app.
2. Write a note and open the app the next day. A second file is there. After four days there are three.
3. In Files, delete that folder. The next day, or after Make one now, the page and Options say that it can't be reached. Pick another.
4. With a PDF manual in a game, the switch With PDFs of manuals and guides shows how large they are. Save a backup with it on.
5. Tap Check a backup file and pick it. It says that it is whole and matches. Write a note and check again: the two columns differ by one.
6. Open Move to the TestFlight app at the end of the page. Delete nothing before its step 5.

### M3-43, Siri and the Action button

1. In Options, search for Siri and open the page. Say one of the sentences with the app closed. The app opens and does it.
2. Say "Start my timer in Press Pause", then "Pause my timer in Press Pause". Siri doesn't pause your music instead. Say so if it does.
3. In the iPhone's Settings, put Add a Note on the Action button. One press, and the app listens.
4. With the lock on, each of them asks for Face ID first.
5. With no game set to Playing, it says to pick one.

### M3-82, sharing into the app

Leave Remove App Groups off in RyukSign, and don't remove anything under PlugIns.

1. Take a screenshot in any app. In Photos, open it, tap Share and pick Press Pause. If it isn't in the row of apps, tap More at its end. The app opens and asks which game.
2. Pick a game, write what it shows and tap Save. It is under Photos on the game's page. Tap Undo and it is gone. Share one picture again, tap Map and name the place: it is at the top of Maps.
3. In Safari, share a page of a guide. It comes with its name, and is under Links after Save. Share it again: the app says that the game already has it.
4. Share a video from YouTube. It is a Video already.
5. Tap Start session on a game first, then share something. That game is picked already, and Change picks another.
6. Start a note in the app, leave it half written and share something from Safari. After Save, your note is still there.
7. Tap Cancel on something you shared. Undo brings it back.
8. Turn on the lock and share something. The app is covered until Face ID, and no game's name shows in the other app.
9. If the app doesn't open by itself, a small window says that it's saved. Open Press Pause: it is there. Please say so if that happens.

### M3-86, Photos album

1. In Options, open Photos album and turn it on. The iPhone asks for your photos: pick Allow Full Access. If you pick Limit Access, the switch stays off and the page says what to do.
2. In a game, take a photo with Camera. In the Photos app there is an album called Press Pause with it in it, sharp and in full size.
3. Add a picture with Choose. It is in the album, and only once in your library.
4. Copy a picture in Safari and paste it as a cover. It is in the album.
5. Share a screenshot from Photos into the app. It is in the album, and only once in your library. Please say so if there are two.
6. Delete a photo in the app. It is still in Photos.
7. In the iPhone's Settings, take the access away, then add a photo. The app keeps it and says that it didn't get to the album.
8. Turn the switch off. New pictures stay in the app only.

### Tabs and moving notes

1. Hold a tab on a game's page until the tabs wobble, keep holding and drag it. A gap opens where it lands, and the other tabs move up and down, or sideways in a row. Letting go moves nothing twice. Tap Undo.
2. While they wobble, tap the X on Items. The tab goes, and everything in it is still in Journal. Tap Undo.
3. On one of your own tabs the X deletes the tab. What was in it stays in Journal. Tap Undo, then Done.
4. Hold a tab or a title bar again, then tap an empty spot or another button. The moving ends, and that button does nothing until you tap it again.
5. Hold a note and tap Move to... Pick Items. It is on that tab now, with its photos and links. Tap Undo.
6. Start a new to-do. The whole page shows first, and the keyboard comes when you tap the text box. A new note opens the keyboard right away.
7. Pause a game without tapping I'm done and start another. Home shows the new one first under Now playing.

### Windows and shelves, after build 84

1. Open, shut and fill the page with a box on a game's page, then with Now playing. It moves smoothly, nothing jumps at the end, and the words don't stretch. With Reduce Motion on, nothing moves.
2. Now playing has the three buttons too. Shut or hide it while the timer runs: the small bar with the time comes back at the bottom. Show Now playing is at the end of the page.
3. Hold a box until it grows, then drag. The others shut and slide aside for it, and letting go opens them again. Undo puts it back. Try it by the title bar and by the middle of a long box.
4. Hold a box and keep still. Its menu opens, also when you let go before it does. Move boxes makes them all wobble until Done.
5. On Home, hold a game until it grows and drag it along its shelf. The other games make room. Sort says Custom now. Undo brings the old sort back.
6. Drag a game to another shelf. Its status changes, with Undo. States without games show at the end of the page while you drag. Holding near the top or bottom scrolls.
7. In Up next, tap Reorder. Hold a game until it grows and drag it: the others slide aside. Held still, it opens the game's menu.
8. Hold a game and keep still. Its menu opens. A quick swipe over covers still scrolls.
9. In Quick add the page reaches down to the end of the screen. Tap it: the box slides up, and the game, the kind and Save are in one row above the words, with the phone closed and open. Write more lines than fit, and the line you write stays in sight.

### Options in four boxes

1. Options has Settings, Your games, Backup and files, and Help. Lock and privacy is the third row, and says whether the lock is on.
2. Tap a title bar: the box shuts. Two taps fill the page. Hold a box and drag it, then tap Undo. Hold one still: its menu has Full page and Move boxes, and no Hide.
3. Shut one and move one, then close the app and open it again. Both are as you left them.
4. Look and feel, Timer and widget, and Lock and privacy have every setting from before, set the way you left it.

### Welcome back and Controls

1. Open a game with no session for three weeks and tap Start session. A message says how long it has been, and Catch up opens Welcome back. A game played this week just starts.
2. Scroll down. Start session stays at the bottom. Type a new goal: the button sits above the keys, with the phone closed and open.
3. Its boxes shut, fill the page and move as on a game's page. Dragging one down doesn't close the page. Tap Listen there, come back, and tick a to-do. It is still ticked, and is a goal once you start.
4. On a game's page, tap + Controls under Wiki and links and write two. A closed Controls box shows at the end of the page. Open it, close the app, and it is still open. Welcome back has it too, last and closed.
5. Search for a word from the controls. The game comes up.

### What you did, where you're going, and Try it here

1. Open the sample game. The Recap box has a check mark with what you did, and under it an arrow with where you were going.
2. Tap Update. Type only what you did, and Save. Where you were going is still the same. Tap Undo.
3. Tap Update again and pick a to-do under Where are you going next?. The recap shows it with its box.
4. Tick it there. It moves up to Done since then, and the recap asks where to next. Pick one.
5. Play a session and end it with only what happened. Where you were going stays.
6. Look at Now playing on Home, Welcome back, the widget and Listen. All of them say the same next step.
7. Add an item called "Small key". The message says it may help somewhere. Tap Show.
8. In Try it here, tap a line. The door or note opens. Go back, tap an X, then Undo.
9. Open Come back to on the Maps tab. What you may have the answer for is first.
10. Repeat steps 1 to 4 and 8 with VoiceOver, and once with large text.

### Player, levels and badges

1. Tap Player. The level matches the games you have finished, with old ones counting up to level 5. Badges you earned come first and have a color.
2. Tap Change name and look. Try each part, Surprise me, and Save. What isn't unlocked is faded and says its level.
3. Set a game you are playing to Beaten. The message shows your player and the bar, and at a new level what came with it. Tap Undo: the bar on Player is back where it was.
4. End a session. Your player waves under the buttons, and covers nothing.
5. Look at Player with the phone closed and open, in a light and a dark theme, in One-Bit, and with large text. No tab is cut off.
6. In Options, Look and feel, turn off Player, levels and badges. The tab goes, and finishing a game has the plain message. Turn it on again: that game has counted.
7. Repeat steps 1 to 3 with VoiceOver, and step 3 with Reduce Motion.

### Home, Notes and Options

1. The menu has Home, Quick add, Player and Options. Home has Now playing on top, then Pinned and Up next as closed shelves when there is something in them, then your shelves.
2. Tap Switch game and pick another. It is in front now, and closing the app keeps your pick. Hold its cover for the same menu as on a shelf.
3. Tap + Note. The keyboard opens, and Save stays above it with the phone closed. Slide the row under the text sideways and pick To-do or Discovery.
4. In Quick add, write something, pick a game and a category, and save. It says where it went, and Undo takes it back. Tap the words of that message instead, and what you saved opens.
5. Save a second one without a game. It is listed under No game yet. Tap it and move it to a game.
6. Delete something on a long page and scroll to the end. The message at the bottom covers nothing you need.
7. Start and pause the timer. The icon has the theme's color while playing and a quiet one while paused, also in the Island and on the Lock Screen.
8. In Quick add, pick a game and To-do. Add steps and Count show, and saving with neither works. Add three steps with the keys up: the step you type stays in sight with the phone closed and open, and you can scroll to Save. Then pick No game yet. It says the steps will be saved as text, and they are back when you pick the game again.
9. With no session open, the window on Home says Continue playing. Tap Start session and start: it says Now playing, also while paused, until I'm done.
10. Under Up next on Home, tap What should I play? It is the same page as in Options.
11. During a session, open Quick add. That game is picked already, and No game yet is right beside it. Pick that, write something, go to Home and come back: your words and your pick are still there.
12. On a game you played this week, open the Recap box and tap Welcome back. It says when you last played.
13. In Options, under Timer and widget, turn off Time my sessions and start a game. It has only I'm done, with no clock, and nothing shows in the Island. The time you had before is still there.

### Reading and hearing what you wrote

1. Tap a long note on a game. All of it shows, with Listen and Edit at the top. Scroll down: both stay in sight.
2. Tap the small speaker beside Edit. It turns into one row: back, pause, forward, Stop and the speed. The line being read is marked. Tap another line and it goes on from there. Change the speed, pause and go on. The arrows beside Pause go five seconds back and forward, also into another line. Tap one three times quickly: it goes 15 seconds. Pause, tap an arrow and go on. Try Phonon, Kokoro and the phone's voice, at 1x and 2x. Do the same on the Listen page and in Notepad mode, where the row is at the bottom above the bar and a tap on a line goes there while it reads.
3. Tap Edit, change a word and save. You are back at the note, with the new word.
4. Do the same with a to-do, a mystery, a character, a place, a session, a thought and an achievement. Listen and Edit are in the same place on each.
5. On a game's Notes tab, tap the speaker under Game notes. In Quick add, tap a note without a game.
6. Hide the text of a note. Its page shows only the harmless name, and Listen says only that. Show once brings it back until you leave.
7. Hold a note. The menu has Listen and Edit too.

### Text boxes and lists that use the whole page

1. Tap + Note on a game. With the keys up, the line being written and Save can both be reached. Put the keys away: the text box grows down the page and Save sits at the bottom.
2. End a session with Session notes. Both text boxes share the room.
3. Open every tab of a game, also one with a single note and one with nothing in it. The box goes down to the end of the page, with as much room under it as beside it. On a tab you made, Change this tab is at the end of the box.
4. Open Options, Timer, and + Character. Those boxes keep their own size.
5. On a game's Notes tab, shut Game notes and open it again. Nothing jumps.

### Notepad mode and Markdown

1. On a game's page, tap the square at the top right. The folders of that game open. Tap Notes, then + Note.
2. Type `# Plan`, a new line, and `Take the **lamp** to [[`. The heading is large and lamp is bold at once, and the signs only show on the line you are on. Characters, places and notes of the game are offered above the keys. Tap one.
3. On a new line tap the box button and write two things. Each new line gets a box. Undo takes back one step at a time. App mode stays at the left end of the bar and the arrow at the right, the rest slides sideways, and iOS changes none of your words.
4. Tap the arrow. The page is formatted. Tick a box, tap the link, and go back with the arrow, or with Back in the strip on a closed iPhone Duo. Tap in the middle of a sentence: typing starts there.
5. Close the app from the app switcher in the middle of a word and open it again. The words are there.
6. Tap the square in the same corner. You are back in the same game, and the note is on its Notes tab, with the same formatting when you open it.
7. Rename something a note links to. The link has the new name and still works.
8. Delete all the words of a note and put the keys away. Undo brings the whole note back.
9. Do the same from Home. All games are there as folders, and what has no game is under No game yet.
10. On an open iPhone Duo the folders stay beside the page. Fold it while writing: no word is lost and the cursor stays.
11. With VoiceOver, the square says Notepad mode, and App mode on the other side.
12. Open a note and swipe from left to right anywhere on it. The folders slide in with your finger, and you stay in Notepad mode. Swipe back to close them. While you write, start the swipe at the left edge, because a finger in the words moves the cursor.
13. Hold a note in the folders and drag it. A gap opens where it goes, a folder it can go in gets a frame, and the note says which one. A shut folder opens when you wait over it. The order stays, also on that tab of the game, and new notes go on top.
14. Hold a note without moving: its menu opens. With the trash bin on, drag one into it and tap Undo.
15. Drag a note from No game yet onto a game. Drag a place onto another place: it goes inside.

### Scripts for videos

1. In Options, open Scripts and turn on Write scripts. Every game now has a Script tab.
2. While playing, tap the three dots on a note, then Use in script. Do the same with a character. Both wait under Saved for the script.
3. On the Script tab, pick Review. Tap Hook and write a few lines. The time to say it grows as you write.
4. Under the page, tap + From your journal, tick two things and add them. Tick one when you have used it, and tap it to read the whole note.
5. Hold a part and drag it. Remove one, then Undo: its words and notes are back.
6. Tap Listen, then Share. Send the file as a PDF and as Markdown. Something you hid isn't in it until you tick Hidden spoilers, and that is off again next time.
7. Read a part aloud against a clock. If the time is off, change How fast you talk.
8. Delete the script and start another from Talking points. Write a few short lines: it counts points and shows no time. Look at More outlines too.
9. Tap New script and start a second one. Both names are above the parts now. Go between them, rename one, and delete one with Undo.
10. Turn Write scripts off: the tab is gone. Turn it on again: everything is still there.

### Timeline

1. Open Recap on a game you have played for a while and tap Timeline. It is also behind the three dots on the game's page.
2. Put a finger on the strip and slide. The page goes along, a label names the day, and the phone buzzes a little at each one. Go up and down a bit while sliding: the page doesn't scroll away or go back.
3. Scroll the page by hand. The frame on the strip follows.
4. Tap Milestones, then All. You are still at about the same day. Turn the order around with View at the top, leave and come back: it stayed.
5. Tap a note, a session and a photo. Each opens to read, and Back returns to the same spot.
6. On an open iPhone Duo, fold it halfway down the page. The strip still points at the day you see.
7. Tap The story, then + Event. Write three events with Year 988, Year 1012 and Year 990. The last one should land in the middle.
8. Hold an event and drag it, then drag one to the bin and tap Undo. Hold one without moving for its menu.
9. Tap an event to read it, and Edit to move it with After or give it a real day. It should then be in What you did.
10. Tap View, then Sideways. Slide the line with a finger. The frame on the strip follows, and a finger on the strip moves the line. Tap a round sign: the list opens at that day.
11. Tap The story while it runs sideways. Tap an event to read it, and hold one for its menu. Fold an open iPhone Duo: the line stays at about the same place.

### Sharing notes as files

1. Write a note with a heading, a list, a ticked box, bold words and a link. Open it and tap Share, then PDF. The share sheet opens, and Quick Look shows the formatting in black on white.
2. Save it to Files. Then share the same note as Text and as Markdown. The text has no signs of Markdown but keeps its lists, and the Markdown is as you typed it.
3. Share a note of several pages as a PDF. No line is cut in half between two pages.
4. Hold a note in a list and tap Share. In Notepad mode, use the three dots. A character, a place, a session and Game notes have it too.
5. Hide a part of a note, tap Show once, then share it. The hidden part isn't in the file. Hide what the note says: Share only tells you why there is no file.
6. Share a whole game from the three dots on its page, and the whole journal from Options, Backup.

### The trash bin

It is off at first. Drag a game, a box, a tab, a step and a pin into the bottom left corner: no bin shows, and nothing is deleted. Then turn on Options, Look and feel, Trash bin while dragging.

1. Hold a game on Home and move it. A bin peeks out of the bottom left corner. Drag straight down until the page scrolls: it stays out of your way.
2. Move towards the bin. It comes up and its lid opens. Over it, it turns red and the phone buzzes. Move away again and drop the game on its shelf: nothing is deleted.
3. Drop a game in the bin. It is gone, Undo brings it back, and without Undo it is in Deleted. From the Up next shelf, the bin only takes it out of the line.
4. On a game's page, do the same with a box (Put in More), a tab (Turn off, or Delete for one you made) and a step of a to-do. Journal has no bin, and neither have the boxes in Options.
5. While editing a to-do, drop a step in the bin. The line with Undo is under the steps.
6. On the board, drop a card in the bin. Only the card goes, and Undo at the top brings it back.

### Small sounds

1. Turn silent mode off and the ringer to the middle. Hold a game and drag it: cloth, a card as the others make room, and a tap on wood when it lands. Shut and open a box, save a note, tick a to-do, and, with the trash bin on, drop a game in it. Each has a short, soft sound.
2. Play music in another app and do step 1 again. The music goes on, just as loud.
3. Tap Listen and tick something while it reads: no sound.
4. Turn silent mode on, then off again and turn off Small sounds in Options, Look and feel. Both are quiet, and the buzz stays.

### M3-96, changing many games at once

1. On Home, tap Select, with the check box, on the line under the title. The bookcase stays as it is, and every game gets a box to tick. Tap a few. The title counts them. Drag one of them to another shelf: all of them come along, land one after another, and one Undo puts them back. With Simple shelves every shelf opens into a grid instead, without dragging.
2. Tap All on a shelf, then None. Pick a list under Show, such as Beaten, and tap Select all. What you picked before stays, and a line says how many aren't in this list.
3. Tap Change. The covers on top are the games you picked. Tap On hold. All of them move, and one Undo puts each back where it was.
4. Do the same with Favorite, Up next, Collections, Archive and Delete. After Archive and Delete nothing is picked any more.
5. Mark a few games Beaten that weren't. Finished on stays empty, and Your year doesn't count them.
6. Scroll far down, hold a game until its menu opens and tap Select. That game is picked and still in sight.
7. Tap New collection under Collections. The page has your games ticked. Save, and you are back with the same games picked.
8. Repeat in the list without covers, with large text, with VoiceOver, and fold the phone while picking.
9. Hold one game and tap Collections. Tick one, take the tick off another, and Save. Undo puts both back. On the game's page, Collections are in the Status box without tapping More lists.
10. In Options, open Collections. Hold one and drag it to another place, then use the arrows. Open one and pick an emoji. The order and the emoji are the same on a game's page and in the menu of a held game. Drop one in the bin, and Undo brings it back with its emoji and place.

### Easy to reach

1. Open a tab you made and tap + Note. That tab is the first button under the text. Tap another: nothing in the row moves. The same goes for a place, from + Note on a place's page, and for the game in Quick add.
2. Tap the three dots beside the status at the top of a game's page. Edit, picture, sharing, copies, playthroughs, archive and delete are there, from every tab.
3. Tap the three dots on a note or to-do. The menu is the one from holding it.
4. Open a long form, such as Progress and rating, and scroll. Cancel and Save stay on top, below the clock, and with the keys up too. On an open iPhone Duo they line up with the form.
5. Home has + To-do beside + Note under Start session. Holding a game has it too.
6. In Options, tap the magnifier and type "face id", then "theme". The pages for them come up.
7. Tap the status icon at the top of a game's page. Under the play states are Favorite and Up next. Turn both on: the status stays as it was, and Undo takes each back.

### Small helps

1. In Progress and rating, write "yesterday", "last friday", "Dec 24" and "March 2024" under Finished on. The line under it says which day that is. Say one with the microphone too.
2. Open Search. Under the box is Lately, with what you wrote or changed last. Tap one. From a game, only that game's things are there.
3. Hide spoilers on a note says All of it, and one tap on Hide does it. Only some parts has the list.
4. Tap the time under a game's title while no session is open. Tap +30 min and Save.
5. Save a backup file. Options and the backup page say that the last file was made today.
6. Start a to-do, write something and tap Cancel. The message says "Not saved". Tap Go back to it: the form is there with your words. Without that tap, the next to-do starts empty.
7. Tap Share on a note, then Copy the words, and paste it in Messages.
8. Copy a few lines in Notes. In a to-do tap Add steps, then Paste a list. iOS may ask first. Each line is a step, and Undo takes them out again.
9. Tap the three dots on a counter or a checklist you have begun, then Start over. Undo brings the count and the ticks back.
10. With eight or more, Places and Deleted have a box to find one in. In a large library, Up next has one too, under Add a game.
11. Start a session, finish a to-do and write a note. Tap I'm done, then Session notes. Both are under the box, and a tap puts one in your note or takes it out.

### What a game is about

1. Open a game you looked up before. In Details, tap Look up a description. It shows there, with who made it and how many can play.
2. Look at the back of its box. A game you haven't started has it on top, and one you play has it under your own story. Tap it to read all of it.
3. Tap Edit, change the words and save. Look the game up again: your words stay.
4. In Search, type the name of a developer.
5. Turn on airplane mode and tap Look up a description on another game. A line says that the lookup isn't working.
6. In Options, tap Descriptions. Tap the button and leave the iPhone alone: it counts up and the screen stays on. Tap Stop, then go on. Your own words stay, and games it can't tell are listed at the end.

### Search the web from a note

1. Open a note about something you are stuck on. At the end of the page, tap Search web. A box shows the game and the first line of the note.
2. Change the words, then tap Search Google. Google opens over the app with your words, and Done brings you back to them.
3. Hide the whole note as a spoiler. Search web is gone, also after Show once. Hide only its details: the words in the box have none of them.

### To-dos of every game

1. In Quick add, tap To-dos at the top. Each game you're playing has a box with three to-dos at most, goals first.
2. Tick one. It stays for a moment and leaves, and no other takes its place. Undo brings it back. Go back and open the page again: now there are three again.
3. Tap 2 more, then Show fewer. Tap +1 on a count, + To-do in a box, a to-do to read it, and a cover to open the game.
4. Open Not playing now and tap a game in it. Turn an iPhone Duo open: the boxes stand in two columns.

### Sync

Only with a made-up journal, and once the server is set up with docs/SYNC.md. On a computer it also works between two browsers.

1. In Options, Sync, type the invite word and tap Start syncing. It says Up to date.
2. Tap Show the code. On the other device, type it under I have a code. The games, notes and covers come over.
3. Write a note on one, wait a minute, and look on the other. Leave the app right after writing, too.
4. Turn on airplane mode on both, change the notes of the same game on both, and turn it off again. A message says it changed on two devices. Both versions are in Options, Sync, and each button does what it says. Undo brings the choice back.
5. Keep a note open on one while it changes on the other. Nothing jumps while you write, and the change comes in after.
6. Start a timer on both. The one started last goes on, and no time is counted twice.
7. Restore an older backup on one. It asks which journal counts before anything goes out.
8. Give your player a name. It shows on the other device.

### Pick a platform

1. In a game's Edit details, tap the button under Platform. A list opens over the page, with the platforms of your own games on top. Pick one and save. On Home the game stands in the box of that console.
2. Open the list again and type "ps2". PlayStation 2 is there. Type something that isn't on the list, and tap Use. No platform at the top takes it away again.
3. The same list is under More details while adding a game, and for another copy.

### The day a game was beaten

1. Set a game you are playing to Beaten. The message says "Beaten today", and Progress and rating has today under Finished on. Undo takes both back.
2. Add a game and set it straight to Beaten. Finished on stays empty, because it was most likely beaten long ago. You can write the day yourself.
3. Set a game to Beaten, then back to Playing on the same day. The day goes again. A day you wrote yourself always stays.

### Your year in games

1. Home has a box with your year until the end of January, right under the Playing shelf. Tap Look back. It has a picture with your covers, your favorites, and what stood out.
2. Tap Share there and save the picture to Photos. Every cover is on it, also the ones that are photos, and none is cut off or empty.
3. Tap the line under Home's title. Your year opens, with a box for each month. The games you beat have a check in that month. Time you recorded shows at the top, in each month and under each game. A game without any shows no time.
4. Tap List, then the three dots on a game, then Months played. Turn a month off and another on, and save. Undo takes it back.
5. Tap + Game and type one you played years ago. Pick its year, tap Not sure when, and save. That year is now under Show.
6. Pick a month under Beaten for it. Its own page says it was finished in that month.
7. Tap Not now on Home. The box goes, and Undo brings it back.

### Ratings in any scale

1. On a game's page, scroll to Progress and rating. Tap the words beside the stars, such as Not rated. The keys come up with a box and Scale beside it.
2. Type 4: four stars fill. Pick Out of 10 under Scale: now it is two. Type 87: Scale goes to Out of 100 and 4.35 stars fill. Try 4/10 and 75% too.
3. Save. Only the stars and how many there are show. Tap them again: the number and the scale are the ones you typed.
4. On Home, the cover's stars fill to the same share.
5. Open another game's rating. Scale is the one you used last.
6. Tapping the stars still gives whole and half ones, and clears them.
7. Ratings you gave before the update are the same as they were.
8. In Options, Look and feel, turn on Ratings in % on covers. Covers on Home and in your year now show a star and a number such as 87%. The game's page still has stars.
9. Add a game you beat years ago. Under its title, tap Beaten, type a rating such as 8.7/10 and tap Save at the top. Both are on its page, and Finished on is empty.

### Finding a game in a large library

1. With more than ten games, open Quick add. A magnifying glass stays at the right of the games, or Pick a game shows when none is being played.
2. Tap it and type part of a name, without signs such as '. Tap the game: it is picked.
3. Tap the text box, then the game above the words. The list has the same box. Type a name and tap the game: the keyboard stays up, and the cursor is back in your words.
4. On Home, tap the magnifying glass and type a game's name. Tapping it opens the game.

### Drawings in notes

1. Open a game and tap the pencil beside + Note and + To-do. Draw with one finger. The line stays under it, and the page behind never moves.
2. Put two fingers on the sheet: it moves and zooms, and no line is left where they landed. Tap Show all when the drawing is out of sight.
3. Draw a rough line, circle or box and hold still at its end. It turns neat with a small buzz.
4. Tap Line and draw. It is straight from the first spot to your finger, and locks when it is nearly level or upright. Try the marker over writing, the eraser, Undo and Redo. Under the three dots, change the paper.
5. Draw a line and close the app right away from the app switcher. Open it again: the line is there.
6. Give the drawing a name and tap Done. It is in the Journal with a small picture. Tap the picture to go on.
7. Open a note you had before and tap Add a drawing. In Quick add, pick a game, write something and tap + Draw: the words are saved, and the drawing goes with them.
8. Hide the drawings of a note with Hide spoilers. The small picture is gone, and its page asks first.
9. Delete a drawing under the three dots, then tap Undo.
10. Open and close the iPhone Duo while drawing. The drawing stays, and the tools find their place.
11. With an Apple Pencil (USB-C) and iOS 27.2: write a few lines with the hand on the glass. Only the Pencil draws, and a finger moves the sheet. Under the three dots, Fingers draw too brings the finger back.
12. Share the note as a PDF, and look at it in Obsidian when the switch is on. The drawing is there on white.
13. With VoiceOver on, every tool says its name and which one is picked, and a drawing says how many lines it has.

### The bookcase on Home

1. Open Home. Your games stand in a bookcase, and each shelf's name is a card under the board above it.
2. Tap a game. Its box comes up in front of the shelves. Turn it with a finger: it stays that way and nothing opens. Tap it: it opens, and another tap shuts it, on the disc or cartridge too. Tap Flip it: its back comes up close, with its system, year and playtime in a box beside the cover, where you left off, your goals and its state. Scroll down: the joke comes at the end, on black, and runs into the strip with the logo, an age rating, a catalog number, a seal and the bar code. The cover and the box beside it are equally high on every game. For a game that says what it is about, that is in a box under the cover on a closed Duo, with the goals beside it. Tap it: all of it opens across the page, and another tap shuts it. Open the Duo: it is on the left, and the goals are on the right. Pull further: it stays black. Tap Put back: it goes back.
3. Tap a game twice, quickly: its back comes up at once. Hold a game and let go: it glows, and the first three times it shows a swipe. Swipe across it: its spine, then lying down, then its cover, and the other way back. A swipe up or down on it still scrolls the page. Lay two beside each other flat, and they stack. Tap Select and tick a few: the round arrow beside the names turns all of them.
4. Drag the top game of the last stack to the right of it. It starts a new stack, also after you close the app.
5. Tap Spines on a shelf. All of it turns, and the button says Stacks. Close the app and open it again: everything stands as you left it.
6. Hold a game. It grows, then pops with one small shake and a buzz. Pull it up a shelf. The page stays still, and games make room. Keep going until the box touches the top: now the page moves.
7. Hold a game over another shelf and let go right away. It lands in the gap, with Undo. Undo and Redo are now at the end of the names: go back several steps and on again. While you hold a game, tap with another finger: it turns. Slide that finger up and down: the page scrolls, with a little glide. Slide it sideways on a shelf: the shelf slides, and the box leans. Turn both fingers around each other: the box turns.
8. Slide a long shelf quickly, back and forth, and a little slanted. Then hold a game at its right side until the shelf slides, and go straight to the left side: it turns around at once. Nothing stutters, and no game covers a divider or a name.
9. Tap a game: its box is there in less than half a second. Swing a held game around quickly: it stays under your finger, and only tilts. Let one go gently, then throw one down: the second lands harder.
10. Tick four games and drop them on another shelf: they are dealt out one after another, with one buzz. Undo: they travel back. Turn them with the round arrow, twice, and tap Undo: all of them stand as before.
11. Hold a game in the bottom right corner of the shelves: the page or the shelf moves, never both at once.
12. In Options, Look and feel, Shelves, pick No bookcase, then Bookcase again. The last spine on a shelf leans a little, also for someone who had Cozy before. Turn off the dividers and the names.
13. Open the iPhone Duo and close it on Home, also with a box up close. Both use the room there is.
14. With VoiceOver on, a game has Open, Turn and More actions, and the back reads from top to bottom.
15. Tap a game. Put back is at the top left, where Back is on other pages, and at the end of the strip on the Duo. It stays there on the open box and on the back. Pull down from above the box: it goes back to its shelf. On the back, swipe left and right: the next and the last box. Pull the back down at its top: it goes back.
16. Open a box and pull the disc or cartridge to Play. The button is a slot now, and the game goes in and plays. Let go anywhere else: it goes back in the box.
17. Hold the Home tab: the game on the stand opens. In a list of to-dos, swipe a row to the right: it is ticked. Swipe one to the left: Edit, Pin and Delete.
18. Change the play state of a game a few times, then tap its icon on the back: Play state history lists them.

### The current game

1. The game you play stands on top of Home, beside its console and a monitor, and a see-through copy of it is on its own shelf. Tap the console: the box opens, the game goes in, the switch goes on, and the game's page comes out of the monitor. Back goes into the monitor again. Tap while it runs: it is over at once.
2. Scroll far down, tap a game and tap Play. Home goes up to the console, the game goes in, and after Back you are where you were.
3. Give games different systems and play each. The console, the monitor and what goes in change with it. In Options, Shelves, turn the joke names off: there is no console, and it still plays.
4. Hold a game: its console and the back of its box come up under the names. Lay the lower half of the box over the console and let go, and it plays. Lay another over the little back: its back comes up close. Drop another on the shelf on top: it becomes the current game, with Undo.
5. Open a game you had goals for before this build. They are in Goals, on its page and on the back of its box. Add one and tick one.
6. Tap Start session. The timer starts and no page opens.
7. Turn on Reduce Motion and play a game: its page opens at once.
8. With VoiceOver, go through the shelf on top, a box in your hand and the back of one.

### Several bookcases

1. Make a collection or two in Options, Look and feel, Shelves, Collections. On Home their names are in a row above the shelves, after All games and Favorites.
2. Scroll down and tap another name. That bookcase has only the games of the collection. Tap All games: you are back where you were.
3. In a collection, drag a game to the bin. The bin says Take out, and the game is still in All games. Undo puts it back.

### Manuals and guides

1. On a game's page, tap + Manual under Guides, then Pick a PDF. If the picker gives nothing, open the PDF in Files, tap Share and pick Press Pause.
2. Tap Read. Scroll through the pages, make one larger with two fingers, a double tap and the plus button, tap the page number to go to another, and find a word. Then open the Duo. Held wide, the page is on the left and all controls are on the right. Held upright, the page fills the screen and the controls go after a moment. Tap anywhere to bring them back, and again to send them away. The page stays at the same spot each time.
3. Tap + Guide and add a long guide website. Read far down, close the app from the app switcher, open it and tap Keep reading. It goes back to the same spot. A touch stops it while it looks.
4. Add a YouTube video as a guide. Watch a minute, leave and come back: it goes on there. One that can't be played in apps offers Open in YouTube.
5. Tap Full page and go back. The box has the new place.
6. On Home, tap the box of that game and open it. The manual's first page lies in the lid. Tap it: it grows to the whole page. Back puts it into the case.
7. Restore a backup in another copy of the app. The manual is still listed and says its PDF isn't on this phone.
8. Open a guide website on the whole page, tap the three dots and Save as a PDF. It goes down the page, comes back, and the message opens the PDF. Turn on airplane mode and open it from the box.
9. On the same page, tap Make notes and to-dos. Pick Note for one part and To-do with steps for another, leave out a line, and tap Add. Both are in the journal, and Undo takes them back.
10. With VoiceOver, go through the box, the page of a PDF and the parts of a website.

### Small helps beside the game

1. In Quick add, tap + Photo and Camera. Take one, close the app before saving, and open it again. The photo is still there. Save stays gray until a game is picked.
2. Write a new note in a game and add two photos, one pasted. Tap Cancel, then Go back to it. Both are there. Save, and the note has them.
3. Open a photo and tap it. Zoom with two fingers, drag, double tap, and use the buttons. Turn the phone, and open and close the Duo.
4. Add a photo to Controls. It shows in the Controls box and on Welcome back, also in another playthrough. Tap it to read it.
5. In Options, Timer, turn on Keep the screen on while playing. Start a session and leave the phone alone for longer than it takes to lock. It stays on. Pause, and it goes dark as usual.
6. Write a mystery that needs "After I beat the priest" and a to-do "Beat the priest". Finish the to-do. The message says it may help. Tap it: Try it here lists the mystery.
7. Say the name of an item a note needs in a voice memo, and pick Item. The message says the same.
8. End a session, open the session notes and tap + Which save. The recap has it, and the next session asks for it by itself.
9. Draw on a map and put a One-way arrow. Tap it again to turn it. Turn the map: the arrow still points the same way on it.
10. Give a place another name, and find it by that in Search and while picking a place.
11. Pin a note. Welcome back has it under Pinned.

### Home as a list, and text that slides

1. On Home, tap the list button. Each game has a little cover, a box in the color of its state, its system, year and percentage, and your stars, time and last day. A favorite has a gold star on its cover.
2. Find a game whose title doesn't fit. It slides by one time, waits, goes back and stays still. Two titles never slide at once.
3. Scroll down. New long titles slide after the list has come to rest. Scroll back up: the first ones stay still.
4. Put a finger on a long title and scroll away without opening it. It slides again.
5. Show covers again. Long titles under the covers slide the same way, and so does the name of a long tab of your own.
6. Turn on Reduce Motion in the iPhone's settings and open the app again. Nothing slides, and a long title in the list takes two lines.
7. Turn off the glow in Options, Look and feel. The boxes in the list lose their color too.
8. With VoiceOver on, a game in the list says its whole title and every fact once.

### What is used most in front

1. Open a game you never arranged. Goals, Recap, Guides and Journal come first, and More is the last box. Open a game or a layout you arranged yourself: its boxes are where you put them, and hidden ones are in More.
2. Tap each line in More. The box grows out of it, and Back puts it back. In one, tap Keep on the page. Then tap its X and Undo.
3. Add a first photo to a game. Its box comes onto the page by itself. Delete it, and the box waits in More again.
4. On the open Duo, hold a box and drag it to the other side. Close the phone, open it, and it is still there.
5. Tap Tabs and start one that waits. It opens at once.
6. On Home, tap View. Try the list, Show, Sort, Select games and Notepad mode. Pick On hold under Show, then tap the button that says so to see all games again.
7. Read a guide of the game you are playing, then go Home. Its name and place are under where you left off, and a tap goes on reading.
8. With VoiceOver, move a box with the actions on its title bar, also to the other side.
