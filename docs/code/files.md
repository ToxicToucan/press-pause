# Backups, Obsidian and Excel

Read this before changing how the journal leaves the app or comes back.

## Backups

A backup is one JSON file of table rows, in `src/storage/backup.ts`. Add every new table to its list. Drafts stay out. Each table has a SHA-256, and the replaced journal is kept in `before-restore.json`. That copy is written under a new name, checked, and takes the old one's place only after the restore is saved. A marker in `drafts` lets the next start finish that. Only this copy holds drafts, for Undo. `backup-check.ts` finds rows that point at nothing.

One text holds at most 250 MB of pictures (`mostPictures`), because the iPhone's JavaScript can't hold a text much longer than that. That is roughly a thousand covers from the lookup. Below it, a backup is the same JSON file as always.

Above it, the phone makes a large backup by itself, `.journalbackup`, in `src/storage/large-backup.ts`. It is an SQLite file with the same text in `backup` and each picture in a row of `pictures`. In the text a picture's `data` is its SHA-256, so a picture that is missing, changed or switched is refused. Pictures go through memory one at a time. It is one file and not several, so no part can get lost or mixed up. The app tells the two kinds apart by how a file begins, never by its name, and the kept copy is always `before-restore.json`, whichever kind it is. iOS knows the kind from `UTExportedTypeDeclarations` in `app.json`.

An app from before this says that a large backup is damaged. The PC and the browser neither make nor open one yet. They say so, and which journals are too large.

A backup lists the `flaws` its journal already had, so the player's own backup is never refused. Every table of the file's own format has to be there.

## Copies on the phone

The app also keeps five copies on the phone, in `src/storage/copies.ts`: one a day when something changed, and one before a new journal format. A copy is an SQLite file with the tables as they were, so it needs no change for a new table. Photos sit once in `copies/index.db` for all of them, because they never change after they are saved. Never write over `pictures.data`.

## Sync

[SYNC.md](../SYNC.md) has all of it. A restored backup stops the sync until the player says which journal counts.

## Opening files

The iPhone's file picker gives a sideloaded app nothing after Open. So backups and Excel files also open from the Files app with Share: `CFBundleDocumentTypes` in `app.json`, then `+native-intent.ts` and `src/state/files/opened-files.ts`, which deletes only the copies iOS makes in the app's Inbox folder. Sometimes iOS gives the address of the file itself, and that one is only read. Never make the picker the only way in.

## Notes for Obsidian

`/obsidian` has a ZIP and the switch "Keep notes in Obsidian" (`keepsInVault` in settings, off by default). `src/storage/obsidian.ts` writes the notes for both, from what screens may show, so hidden things leave no trace, and the same journal always gives the same files. Give a new kind of record a note or a line there too, and a new property goes in `knownProperties`, or it is taken for the player's. The folder has the app's name because Mitch asked for it.

Links are relative, so the folder works inside a vault and as a vault. An iPhone may never give a picked folder to a sideloaded app, when the certificate is for another bundle ID, so the ZIP has to do for that. Never answer that by changing the bundle ID.

## Keeping an Obsidian folder up to date

With that switch on, the journal stays the source and the vault is a second place to write. `keepInVault` in `src/storage/vault.ts` first takes in what changed there and then writes what the app has. `kept_files` holds marks of what both sides last agreed on, never the words. `vault-page.ts` knows the file: `journal-id` in the properties says which page it is, the player's words stand as typed, and what the app adds is between two `%% app` lines and never read back.

Nothing written may be lost: a page changed on both sides is kept twice, and a file that is missing, empty, broken or still in iCloud never deletes or empties a note. A page open in a form waits (`holdPage` in `src/state/pages-being-written.ts`, drafts), and one that shows its own words reads them again through `useArrivals`. So a new page that saves by itself calls `noteLetter`, and gets both. `src/state/files/vault.ts` says when it runs, and `modules/vault-folder` opens the folder.

It is missing in Expo Go, the browser and tests. After a change run `SEEDS=100 npx jest tests/random-vault` and the simulator check "Obsidian".

## Excel

`/spreadsheet` writes and reads Excel files. `src/domain/files/xlsx.ts` knows the file format and nothing about games, `src/domain/files/spreadsheet.ts` has the columns, the words it understands and what an import would do, and `src/storage/spreadsheet.ts` gathers and saves. Only the Games sheet is read back. A hidden copy of it, named in `originalSheet`, tells what was changed in Excel from what changed in the app since, so newer notes stay.

A list without the app's IDs only fills in what is empty. A new detail of a game gets a line in `columns`. Never rename a column, because older exports have it: move the old name to `aliases`. `docs/IMPORT.md` promises the headings to people who write their own importer. New games in a list are picked in `new-games.tsx`. `tools/steam` and `tools/playnite` make lists on the player's PC, with the player's own Steam key, which is never saved, shown or sent to anyone but Steam.

`steam-games.cmd` is stored with Windows line endings, because people download it by itself.
