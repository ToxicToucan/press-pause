# Pictures, maps and the board

Read this before changing photos, covers, maps, drawings in notes, reading a picture, or the board of who knows who.

## Photos

Photos are base64 JPEG rows in `pictures`, so they save and back up with everything else. `games.cover` and `games.banner` hold a code such as `photo:<id>@x,y,zoom`. See `src/domain/pictures/picture.ts`. Never fetch search results in the app: "Search web" opens a browser, and the player copies and pastes. From a note it goes through `/game/[id]/web-search`, which shows the words before a tap sends them.

In SQL, `pictureIn` gives the ID in such a code. Something new that holds a picture has to be added to `unusedPicture` in `games.ts`, or its picture is thrown away at the next start, and to `readStored` in `photos.ts`.

`wordsToSearch` makes them from the note without its hidden parts, never from what Show once reveals.

A new note can have photos before it is saved. `new-photos.tsx` keeps them in a draft of their own, `photos/<form>`, and `entries.add` saves them in the same transaction as the note. In Quick add they need a game, because a note without one has no page to show them. `AddRow` is the row of small buttons there, for whatever else can go with a note.

`ZoomPhoto` shows a photo on the whole screen, with the same math as a map. Use it wherever small print matters. Search finds photos by their description.

## Making pictures smaller

iOS put off making pictures smaller while the phone was busy, for minutes, so Save stayed gray. `patches/` gives `expo-image-manipulator` a higher priority, and `buildFromSource` in `package.json` makes the build use it instead of Expo's ready-made copy. Keep both together. The simulator check "A picture while busy" shows whether it still works.

## The Photos album

With "Photos album" on (`/album`, `photoAlbum` in settings, off by default), each picture the player adds also goes to an album in Photos, in `src/state/pictures/photo-album.ts`. Every new way to add a picture has to set where it came from with `setOrigin`, and call `alsoInAlbum` after the journal has saved. That never fails, it only adds words to the message. iOS wants full access for an album, so the app asks for it only there, and choosing a picture never does.

A picture that is in Photos already is added, not copied. One from the share sheet counts as the same only when name, size and MD5 match. Covers from the lookup stay out.

## Where pictures are used

`photos` rows point at `pictures` and say who or what they are about. A portrait is a picture code on `people`. Pictures nothing uses go when the app starts, so every new place that uses one must be added to `unusedPicture` and `readStored`. Lists use `usePhoto(code, 'small')`.

## Maps

A map is a row in `maps` with a picture in `pictures`, saved at up to 2,400 pixels. A pin is a row in `pins`, at 0 to 1 across and down the picture, and points at one place, entry or person. It holds no text of its own. The tab with the ID `place` is called Maps, and has the maps above the places. The Journal tab has the same map in a box (`JournalMaps`), shut until there is a map or a place. On Characters the list comes first and the board is under it.

Mitch chose all of that. The picture keeps one layout size and only its transform changes, or the iPhone decodes it again while pinching. `src/domain/maps/map.ts` has the math, and `mapSearch` the words that Search web looks for. A place with a hidden name is never offered there. What the player draws is JSON in `maps.drawing` and the fog is in `maps.fog`, both on a grid of squares from `gridOf`. A map without a picture has `sheet` as its `picture_id`.

`drawing.ts` and `fog.ts` have the rules, and `map-layers.tsx` draws them as large as the screen, never as the map. A drawing is made of shapes: `area`, `room` and `path` on whole squares, `pen` from 0 to 1, and `stamp` and `label` in squares. `tidy.ts` turns a finger's line into a room or a hallway, `stamps.ts` has the stamps, doors, stairs and one-way arrows, and `map-words.ts` the text and what a door needs.

A door that is locked or can't be entered is under Come back to (`come-back-to.tsx`) on the Maps tab and on Welcome back. Drawing near the edge makes the map larger: `maps.canvas` says how many squares it has and where the first sheet or picture lies in them, `canvas.ts` has the math, and `maps.grow` moves the drawing, pins, fog and marker in one transaction. So always ask `useGround` with the canvas for the size, and `gridOn` for the squares.

Layers are where a shape belongs (`layerOf`), never something the player picks first, and `off_layers` says what is off. `maps.here` is the player's marker, one per game. A map can have several floors, on the same squares: `floors.ts` has the rules. Everything drawn, a `Spot` and a pin can have a `floor`, and none means 1, so never write 1. `FloorRow` shows the numbers once there are two.

`mapOn` gives what is seen of one floor or of all, and with all of them it leaves out what lies under the fog of its own floor. Drawing goes on one floor at a time, through `onFloor` and `putFloor`, and what looks for a door, a text or stairs has to compare floors. `maps.turned` is how the player turned the map. Only `pointOf` and `spotUnder` in `map.ts` know about it, so ask them and never work out a point from `left` and `top`. Pins, stamps and text stay upright, but what an arrow points at turns with the map.

A pin or the marker dropped in the `TrashBin` comes off the map. Taking the picture away gives the map a `sheet:WxH` of the same size. What can be done with a map is in `useMapActions`, for every place that shows one. Pins under the fog are left out in `src/storage/maps.ts`, and putting a pin somewhere opens the fog there. `map-tools.tsx` saves each time the finger lifts. `MapView` stays mounted when drawing starts, or the picture would be decoded again.

`PretendMap` stands there until there is a map. After a pin is dropped, `rememberDroppedPin` tells the map, which opens the card of that pin with + Note first. The note is never asked for. About a place or person it is linked as from their page, and about another entry it keeps that in `source_id` (`about` in `WriteParams`, `isAbout` in `entry.ts`). For a to-do `source_id` still is the note it was made from. `covered` on `MapView` keeps the selected pin out from under its card.

## Drawings in notes

A drawing is a row in `sketches` and always belongs to a note. One made with the pencil button makes its note, called Drawing until the player gives it a name. A name that is only half typed is saved when the app goes to the background, because iOS can close it there. So search, places, people, tabs and hiding work as for any other note, and there is no tab or box of drawings.

It is kept as lines, never as a picture: `drawing` is the whole sheet as JSON, and `preview` a small one for lists, so a list never reads the large ones. Both are written together by `src/storage/sketches.ts`. Inks are words such as `red`, and `sketch-ink.ts` says which color each has on the paper of a theme. Maps and drawings share `src/domain/basics/lines.ts`. They stay two tools: a map snaps to squares and has doors, floors and fog, and a drawing is only ink on a sheet without edges.

Each line is saved quietly when the pen lifts, and `finish` tells the other pages once the page closes. A new drawing with nothing on it leaves nothing behind.

One finger draws and two move the sheet. Mitch asked for straight lines, so Line is a tool of its own: it goes from where the finger landed to where it is, and nearly level or upright becomes exactly that. With the pen, holding still at the end makes a line straight, a circle or a box (`neat.ts`). React Native can't tell a Pencil from a finger, so `modules/pencil` does and sends its points beside the usual touches. From the first touch of a Pencil only it draws, and fingers and a resting hand move the sheet, until "Fingers draw too" is on. On a PC the wheel moves the sheet, and with Ctrl it zooms (`use-wheel.ts`). Without the module, as in Expo Go, on Android and on the PC, a pen counts as a finger. iPhone Duo takes only the Apple Pencil (USB-C), which has no pressure, so lines have one width.

`list` and `hidesAny` leave out every drawing of a note with anything hidden, because a drawing can tell. Only `reveal` returns those. In Obsidian and in a PDF a drawing is an SVG on white (`svg.ts`, `printColors`). In Obsidian its file gets another name each time it was drawn on, because `folder-sync.ts` takes it that a picture never changes.

## Turning a picture into rooms

"Turn picture into rooms" (`/game/[id]/map-convert`) reads a map's picture in plain JavaScript, in `src/domain/maps/map-reader.ts`, and saves a new map on an empty sheet beside it. The reading is a generator, and `inSteps` in `work-in-steps.ts` runs it a little at a time, so the page stays alive and Cancel works. `survey` reads the picture once, `layGrid` finds the squares, and `readMap` is quick enough for every tap.

`paletteOf` in `map-colors.ts` finds the few main colors, nine at most also in a blurry picture, and the player says what each one is: floors, doors or nothing. Each floor is planned by itself, or walls between two floors get lost. `joinHallways` keeps thin slanted paths whole. Only made-up maps go in the tests. Fan maps belong to their makers.

## Names from a picture

"From a picture" (`/game/[id]/from-picture`) reads the names on a photo of a game's screen, as text only. `modules/read-screen` asks Apple's Vision on the phone several times: for the whole picture, closer, and for six pieces of it, and `joinLooks` puts them together. Vision can pass over a whole list in a large picture, which happened on Mitch's iPhone. The page is a `fullScreenModal`, because Mitch pulled a sheet down while drawing.

The player draws as many boxes on it as they like (`ScreenAreas`, math in `screen-part.ts`) and confirms once. Each box is a list of its own, and words outside stay reachable. It is missing in Expo Go, the browser and tests, so its buttons hide with `canReadScreens`. `src/domain/pictures/screen-text.ts` tells names from headings, stats and buttons, and only decides where a name starts on the list: every word stays reachable.

`screen-list.ts` sorts them into new, there already and "Is this the same one?". Nothing is saved before the player taps Add, `screenNames.save` does it in one transaction, and the picture is never kept. Something with a hidden name is left out of the comparison. GitHub's macOS 27 runner can't read text, so try the reader with `scripts/read-screen.swift` on `macos-15`. Pictures of real games never go in the repo.

## Connections and the board

What two characters or groups are to each other is a row in `connections`, with its proof in `connection_entries`. `board_cards` only says who is on the board and where, so taking a card off never deletes a connection. `src/domain/world/board.ts` has the math and `connection.ts` the words. The list at `/game/[id]/connections` has to do everything the board does.

`connections.list` leaves out both ends of a hidden one, and draws none for someone whose `connections` part is hidden, whoever is on the other end. Undo and Redo there are in `src/state/board-history.ts`, only while the app is open. The board and maps share `CanvasBar`.
