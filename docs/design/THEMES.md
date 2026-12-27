# Press Pause look and themes

Decided by Mitch on 22 December 2026: one layout, called Desktop, with windows and pixel headings. A theme changes the colors. Ninety-Eight also has beveled edges and a solid title bar.

- Nineteen themes: Beige, Brown, Midnight, Cereal Lane, Poster and One Dark Pro, nine popular editor themes (Dracula, SynthWave ’84, Catppuccin, Tokyo Night, Gruvbox, Nord, Monokai, Rosé Pine and Solarized Light) and four old computer looks (Ninety-Eight, One-Bit, Blue Disk and Phosphor).
- `themes.json` has every color for all nineteen and is the source to copy from.
- Default: Beige when the phone is in light mode, Midnight in dark mode, picked by Mitch on 23 December 2026. It was Brown before. The player can also pick one theme to use all the time.
- Retired: the lavender look, the Warm terminal boxed layout, the editor layout and the gray-brown dark version. Brown is Warm terminal's colors on the Desktop layout.

Pictures: `themes.png` compares the first three and `popular-themes.png` the other nine. `beige.png`, `brown.png`, `one-dark-pro.png`, `dracula.png` and `iphone-duo.png` show more screens. `mockups.js` draws them and holds the exact sizes, in iPhone points. To-dos, the counter and filters are concepts for later tasks.

## Colors

| Color | Beige | Brown | One Dark Pro |
|---|---|---|---|
| background | #cbc3ae | #1d1914 | #282c34 |
| surface | #f3eee1 | #2a231a | #2f343e |
| header | #e0d9c7 | #3b3022 | #3b414d |
| tabBar | #e0d9c7 | #2a231a | #21252b |
| surfaceRaised | #f3eee1 | #3b3022 | #3b414d |
| line | #26221c | #7a6646 | #5c6475 |
| shadow | #26221c | #0b0906 | #181a1f |
| mainLine | #26221c | #f2a93b | #61afef |
| mainStripe | #26221c | #f2a93b | #61afef |
| mainTitle | #26221c | #f2a93b | #61afef |
| text | #26221c | #ecdfc6 | #d7dae0 |
| textMuted | #4f493d | #ab9c83 | #a7aebb |
| accent | #b23a24 | #f2a93b | #61afef |
| onAccent | #fff9ec | #1d1914 | #181a1f |
| mark | #b23a24 | #f2a93b | #61afef |
| done | #2f6b43 | #a9bb68 | #98c379 |
| unresolved | #efb93f | #ee8163 | #e5c07b |
| onUnresolved | #26221c | #1d1914 | #21252b |
| selected | #26221c | #ecdfc6 | #d7dae0 |
| onSelected | #f3eee1 | #1d1914 | #21252b |
| box | #fffaf0 | #1d1914 | #21252b |
| boxLine | #26221c | #ab9c83 | #a7aebb |
| link | #26221c | #f2a93b | #61afef |
| danger | #8c2413 | #ff927c | #f0929a |

- `header` is a window title bar. `surfaceRaised` is a quiet button. `main...` colors are for the one main window on a screen. `mark` is the logo.
- `panelLine` is for ordinary windows, lines inside them and closed tabs. `line` is for buttons, menus and checkboxes. The table shows `line` only.
- Recap has title bar lines too, in `textMuted`. Other ordinary windows have a plain bar.
- A game page has one solid accent button, Start or Pause. Start session and End session are outlined. The open tab has a bar and a pointer besides its color.
- A cover's border takes the color of its play state, with a soft glow behind it: 12 points wide at 55%. It's brighter while pressed.
- Each play state has an icon tag, and so do Favorite and Up next. Favorite is a gold star, Up next blue, On hold orange and Started (Tried it) a filled gray, all picked by Mitch on 27 December 2026. They are `status` in `palettes.ts`. A test keeps them apart in every theme but One-Bit and Phosphor, which have one color and rely on the shapes.
- In Midnight, red is only for deleting.
- Cereal Lane follows Mitch's own Linux desktop: slate windows on a green page, like the windows on the wallpaper there. Buttons are a lighter slate on a deep green shadow. The wall's pale plaster is on the main window's frame and picked chips, and a muted gold is on the main button and the open tab. Text is warm white. `openTab: 'filled'` fills the open tab and makes the others slate, like the sidebar there. Some text is lighter than the original so it reads. Statuses use the palette of Mitch's terminal. Only the colors are used, never the picture.
- Poster is neo-brutalist: `heavy` draws 3 point borders and a 5 point shadow under windows, in black on flat bright colors. Mitch picked these colors on 23 December 2026.
- Buttons, chips and pickers are raised in most themes: `keys` gives them an edge and a hard shadow, 3 points deep, or 2 under chips and the small icon buttons. A pressed one drops onto its shadow. Ninety-Eight keeps its beveled edges and Phosphor stays flat, like a terminal. Midnight is too dark for a black shadow, so its buttons keep a light edge and the shadow is a deep blue. Tabs are never raised.
- `link` is tappable text without a button. `box` is a checkbox. `unresolved` is a fill with `onUnresolved` on top, never text.
- One Dark Pro leads with its blue so it doesn't look like Brown.

## Old computer looks

Picture: `old-computers.png`, with more of Ninety-Eight in `ninetyeight.png`.

- Ninety-Eight follows late 1990s Windows, One-Bit the first black and white Macs, Blue Disk the Amiga, and Phosphor a green-screen terminal. The colors are approximations.
- The names are ours, because Windows and the others are trademarks. Do not use those names, logos, icons or system fonts in the app.
- These need five more colors: `onBackground`, `onBackgroundMuted`, `onHeader`, `onTabBar` and `onSurfaceRaised`, for text on each of those surfaces. `themes.json` has them for every theme. In the other twelve they equal `text` or `textMuted`. `link` is for text on the background, not inside a window.
- `style.titleBar` is `striped` or `solid`. Solid fills the main title bar with `mainStripe`.
- `style.bevel` is null or a light and a dark color. With a bevel, a raised window or button has a light top and left border and a dark bottom and right border, still 2 points and with no shadow. Sunken things (checkboxes, text fields, covers) swap the two.
- `statusBar` says whether the iPhone status bar text is light or dark. Ninety-Eight is a light theme with light status bar text.

## Popular editor themes

Colors come from each project's own files, except that some window shades are ours and faint text was lightened (or darkened on the light theme) until it reads at 4.5 to 1. So they are close matches, not exact copies.

- Read on 22 December 2026, the license files for One Dark Pro, Dracula, SynthWave ’84, Catppuccin, Tokyo Night, Nord, Rosé Pine and Solarized are MIT. Gruvbox's readme says MIT/X11. Monokai's colors come from Microsoft's VS Code copy, which is MIT.
- MIT needs the copyright notice and license text included if we copy their files. Add a credits screen naming each project before release.
- MIT does not cover names. Some of these projects also sell paid versions (Dracula Pro, Monokai Pro). Check the theme names before the App Store release, or use our own names. This has not had a legal check.

## Type

- Departure Mono for titles, window titles, buttons, tabs and counters. Its pixels are sharpest at multiples of 11 points.
- Fusion Pixel 12 for notes, captions, lists, menus and text fields, picked by Mitch on 23 December 2026. Every pixel is sharp at 16 and 20 on an iPhone, so body is 16 on 23 and small is 16 on 20 in the muted color. Never use 13, 14 or 15 with it. It has no bold.
- IBM Plex Mono takes its place when “Easy-to-read text” is on in More: body 15 on 22, small 13 on 19.
- Fusion Pixel's strokes are thin, so muted text needs 5.5 to 1. White on Ninety-Eight's teal is 4.77, the most it can reach.
- All three use the SIL Open Font License. Fusion Pixel has Japanese. The font file ships unchanged, because its name is reserved.
- Window title 16.5, screen title 33. Keep text scaling with the iPhone setting.

## Shape

- Windows: 2 point border, square corners, solid 3 point shadow down and right with no blur. The main window has a striped title bar.
- Raised buttons in a row keep at least 6 points between them, so a shadow never touches the next one.
- Buttons 46 high, 44 at the smallest. Screen margin 20, 18 between windows, 12 inside them.
- The selected tab is a filled block. No gradients and no rounded corners. The one exception is the glow behind covers in the Library, which can be turned off.

## Covers without box art

Dithered pixel scenes, 56 by 75 cells, 4x4 Bayer pattern. The title goes under the cover. Real cover art is shown as it is. The four colors are dark sky, light sky, glow and foreground.

| Scene | Beige | Brown | One Dark Pro |
|---|---|---|---|
| door | #5a2b1e #c9683c #f6d27a #26221c | #2a1c14 #8a4a22 #f2a93b #15100c | #21252b #7a5a3e #e5c07b #181a1f |
| light | #2f5a5c #8fb3a2 #f6e7b4 #26221c | #1d2622 #5e7a63 #f3dfa8 #131a17 | #1f2c38 #3f7a9c #e5c07b #171c23 |
| peaks | #a9543c #eab777 #fbf0d2 #26221c | #3a1f1c #b5573c #f3cf8e #1c100e | #30283a #a35661 #eab8a0 #1b1a22 |
| trees | #5d6b3a #c3bd6a #fbf0c4 #26221c | #2b2917 #8b8a3c #f0d98a #17160c | #22302b #5f8a54 #dcd9a0 #171e1b |

## iPhone Duo

Mitch wants the app to work on iPhone Duo. Picture: `iphone-duo.png`, closed and open, drawn at 466 by 678 and 951 by 669 points. Those sizes are [worked out by a developer](https://blakecrosley.com/blog/iphone-duo-for-developers) from screenshot sizes, not published by Apple, so never hard-code them.

- Closed: one column. Open: the Library on the left and the chosen game on the right, with the gap between them on the fold. Choose by available width, not by device.
- Opening or closing keeps the same game, scroll position and unsaved text.
- Apple moves the tab bar to the side when closed, and when open in landscape. Open in portrait keeps it at the bottom. Left and right safe areas differ, so read both. See [Apple's guidance](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo).
- [Expo's guide](https://expo.dev/blog/supporting-iphone-duo) says the system's own tabs (NativeTabs) move to the side by themselves and custom tab bars do not. It also says the side bar needs an 84 point inset. Native tabs can't be expected to match the drawn tab bar exactly.
- Half folded: keep both panes the same width and nothing across the middle.
