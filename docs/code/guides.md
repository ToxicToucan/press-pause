# Manuals and guides

- A manual or a guide is a row in `links` with `kind` `guide`, and `is_manual` for a manual, because that table came first and only takes the kinds of its time. `src/storage/links.ts` turns the two into the kinds the app knows. So hiding, search, playthroughs, Deleted and backups work the same as for any link. Search opens one on its own page in the app, and never shows or finds the address of a PDF.
- The Guides box has only those about the whole game. One about a character or a place is on that page, and opens the same way.
- Mitch laid out the box: a drop-down for the kind, a window that shows what is being read, and More for the others. The guide read last comes first, then manuals. Nothing loads before a tap, or every visit to a game would call a website.
- Mitch thought about splitting manuals and guides. `guidesOf`, `typeOfGuide` and `manualOf` in `src/domain/journal/link.ts` are the only places that know how they belong together.
- `place` is where the player stopped, as in `src/domain/journal/reading-place.ts`. While a guide is open it is saved quietly every few seconds, and out loud when it closes. `newestPlace` has it until then, because the window and the whole page can follow each other faster than a save.
- Focus Mode shows a guide with `keys`, large arrows under it that go on by most of a screen. `turn` does that in each PDF reader, and `turnScript` in a website. The size of a website's words can't be changed in the Windows app.

## Websites

- `site-script.ts` runs inside the page. It is a string and never a function made into one: on an iPhone the app's functions can't be read back as text.
- For the place, only a number worked out from the words at the top of the screen is kept, never the words. With it go which of the same ones it is, how far into it, and how far down the page, for when the words have changed.
- Long pages load in pieces. The script goes to the end until its spot is there, for up to 15 seconds, and holds it a moment while pictures and ads push it down. A touch stops it.
- A page can send the app anything. `toPlace` checks it, the address comes from the phone (Android knows only the site, so `addressOfSender` fills in the rest), and a place on another site doesn't count.
- The page lies on white, whatever the theme is. A site that names no color counts on that, and on Midnight its black words couldn't be read.
- The page shows as the site made it, with its ads. Links into other apps stay shut.

## A website as a PDF, or as notes and to-dos

- Mitch asked for both. Nothing of a page is copied into the app unless the player picks it in the menu of that page.
- `read-script.ts` first goes down the whole page, because many sites load the rest only then, and puts the player back. Meanwhile places don't count.
- The PDF is made by iOS's own printing in `modules/pdf-pages`, so its words can be found. The paper is about as wide as a phone. It becomes a guide of its own, and the website stays.
- For notes the script sends headings, lists and paragraphs. `guide-parts.ts` checks them and makes the parts, also of old guides that are one plain text. The player picks for each part, and a long list becomes several to-dos.
- What was read and picked waits as a draft, so a closed app loses none of it. Cancel drops it, and then the page is read anew.
- A note says which page it is from, except when that guide is hidden.

## Videos

YouTube only through its own player, which its terms ask for. The page it sits on says whose it is, or YouTube refuses with error 153. When the owner of a video doesn't allow it, there is a button to YouTube.

## PDFs

- The file is `Documents/guides/<SHA-256>.pdf` and its link has `pdf:<SHA-256>` as address. Adding the same file again brings a lost one back. The files are not in the journal's backup, and a missing one is a normal state with words of its own.
- Delete forever takes the file along once nothing points at it, in `src/state/files/erase.ts`. A new place that erases links has to go through it.
- `modules/pdf-pages` shows all pages under each other with PDFKit, in Swift. Scrolling, two fingers and a double tap are iOS's own. It is missing in Expo Go, which offers another app instead.
- Mitch chose how the page behaves: as in the listening app Mitch is planning. `readingRoomFor` in `src/theme/layout.ts` has the three cases. On a phone the controls are above and below the page. On an open iPhone Duo held wide the page has the left side and every control the right. Held upright the page fills the screen, and the controls go after a moment. A tap anywhere brings them back, and with VoiceOver they stay. While a manual is read aloud, a tap on a sentence starts there instead.
- iOS opens a PDF from another app through `CFBundleDocumentTypes`, not through the share extension, or Press Pause would be in the share sheet twice. `shared-pdfs.ts` keeps it until the player picks a game.

### The words of a PDF

- `PageReader.swift` gives every word of a page with its place, and `pdf-words.web.ts` does it with pdf.js. A scan is read off its picture by Apple's Vision, on the iPhone only. `pdf-columns.ts` finds the columns and `pdf-lines.ts` makes sentences that know where each word stands. Both came from Alter Vox, so a fix in one belongs in the other.
- Places are shares of the page from its top left, in and out of the native part. Light is drawn on sheets that PDFKit lays over its pages, so it moves and grows with them. Its colors are in `src/theme/paper.ts` and are the same in every theme, because paper is white.
- **Notes.** `use-marks.ts`: a tap picks a sentence, a drawn box becomes a picture with the words in it, and a whole page becomes a picture. `note-from-pdf.ts` puts them in the draft of the usual note form. What was left in that draft stays.
- The way back is a link of the note: a row in `links` with its `entry_id`, the address of the PDF, `start` for the page and `place` for the spot. `isToPage` tells it from a guide. It always opens there, and reading on doesn't move it. It counts for `pdfs()`, so the file stays while a note needs it. A hidden guide is called "Hidden guide" on it.
- **Listen.** `use-listening.ts`: a page with one column starts at once. With more, the player taps the columns in order first, as Mitch decided for Alter Vox, and later pages use the guess. Pages are read two ahead. The order is forgotten when the guide closes.
- **Two pages** is offered where the page would be beside the controls. Then the pages take the whole screen, and the controls come with a tap. The place remembers it in `isSpread`.
- None of these three is on Android yet, and `canReadPdfs` hides them there.

### By its link

Save on the form fetches an address that ends in `.pdf` and keeps the file. When no PDF is there, the player can still add it as a website. A guide's website that leads to a PDF offers to keep it. On a PC `guide_fetch` in `guides.rs` does it, because a page may not read other sites.

## On a PC

- `pdf-pages.web.tsx` draws the pages with pdf.js, for the same controls as on the phone, in `pdf-view.tsx`. Only pages near the view are drawn. The reader of Windows wasn't used, because it doesn't say which page is open. `scripts/pdf-reader.mjs` copies the parts of pdf.js that load by themselves into `public/pdf` after each install. None of it is in the iPhone app.
- The PDFs are in the folder `guides` beside the journal, through `guides.rs`. Only the browser preview keeps them in the browser.
- A website is a second page of the browser of Windows, which `guides.rs` lays over the spot that `site-view.web.tsx` leaves free. It covers anything of the app, so it goes away while a menu is open, makes room for a message, and only opens on the whole page, never in the box.
- The website can't call the program: Tauri refuses every page but the app's own, and `may_open` keeps it from going to the app's own address. The app fetches what the scripts say from a list on the page, every half second. `try-app.mjs` checks that it is refused.
- Save as a PDF prints with the browser of Windows, on its usual paper.
- Not there: links inside a PDF, the words of a scan, and keys such as Esc while the website has the mouse.

## In the case

The manual lies in the lid of a box held up on Home: its first page, or a leaflet for a website. Without one there is the old leaflet and a button to add one. The booklet grows to the whole page first, and then the page of the guide fades in over it.

The app brings no manuals and links to no site that shares them.
