# Bring in games from Steam, Playnite or your own list

Press Pause opens a list of games and shows what is in it. You tick which ones come in, and nothing changes before that. Everything happens on your PC and your iPhone. Nothing goes to the maker of Press Pause.

Save a full backup first, in Options, Backup and restore.

## From Steam

You need a Windows PC and your own Steam key. Steam gives one to accounts that have spent some money there. It is free.

1. Open [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey), sign in and make a key. It asks for a domain name, and `localhost` is fine. Treat the key like a password.
2. Open [steam-games.cmd](../tools/steam/steam-games.cmd), press the download button and double-click the file. Windows may warn about a file from the internet. You can read all of it first, because it is plain text.
3. Paste the key, then the link to your Steam profile.
4. It puts `steam-games.csv` on your desktop. The key goes only to Steam and is never saved.

Steam knows your games and how long you played, but not whether you finished them. So games with time played come in as Tried it, and the rest as Haven't started.

## From Playnite

This works with Playnite 10 and brings your games from every store in it, with status, hours, score, favorite and release year. Playnite 11 will drop extensions of this kind.

1. On the PC, press Windows + R, type `%AppData%\Playnite\Extensions` and press Enter.
2. Make a folder there called `PressPause`, and put [extension.yaml](../tools/playnite/extension.yaml) and [PressPause.psm1](../tools/playnite/PressPause.psm1) in it.
3. Restart Playnite. In its menu, open Extensions and pick Export games for Press Pause.

It only reads your library. Games hidden in Playnite are left out.

## Open the list on the iPhone

1. Send the file to your iPhone, for example with iCloud Drive or an email to yourself.
2. In the Files app, hold the file, tap Share and pick Press Pause. Or open Options, Excel, Choose a spreadsheet.
3. Pick All, Played or Not played yet, tick what else you want, and tap Bring these games in. Undo takes all of it back.

Bringing in the same list again adds nothing twice, and never replaces what you wrote. Covers don't come along. Look a game up to get its cover.

## Make your own importer

Anyone can write a program that makes such a list. It is a `.csv` file in UTF-8, or an `.xlsx` file, with headings in the first row and a game on each row under it. Only Title is needed.

| Heading | What goes in it |
|---|---|
| Title | The name of the game |
| Platform | PC, Switch, PS5 or any other name |
| Store or place | Steam, GOG or any other name |
| Format | Digital or Physical |
| Ownership | Owned |
| Status | Haven't started, Tried it, Playing, On hold, Beaten or Dropped |
| Hours played | A number with a point, such as 12.5 |
| Stars | 0 to 5, or a score such as 87/100 |
| Finished on | A day, such as 2026-12-24 |
| Release year | 2021 |
| Genre | One the app knows, such as RPG or Puzzle |
| Favorite | Yes, or empty |
| Collections | Names with a semicolon between them |
| Review | Your own words |

These headings never change. A list can have up to 5,000 games. The app also reads the names Steam uses, `appid`, `name` and `playtime_forever`, which counts minutes.
