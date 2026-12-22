# Press Pause themes

Mitch, 2026-12-22: likes all three, "maybe warm terminal as default". So all are selectable themes and Warm terminal is the default.
Pictures: the numbered PNGs here. Exact CSS and the cover drawing: `mockups.js` (sizes are iPhone points at 390 wide).
Screens and features in the pictures that the app lacks (counter, to-dos, filters) are concepts. Build them when their tasks come up.

## Tokens (keep these names the same in every theme)

| Token | Warm terminal (default) | One Dark Pro | Beige desktop | Beige desktop, dark |
|---|---|---|---|---|
| background | #1d1914 | #282c34 | #cbc3ae | #33302b |
| surface | #1d1914 | #21252b | #f3eee1 | #45413a |
| surfaceRaised (quiet buttons) | #322a20 | #3a404b | #f3eee1 | #5d574d |
| header (window title, tab bar) | #1d1914 | #21252b | #e0d9c7 | #544f46, tab bar #45413a |
| line | #5b4e3d | none | #26221c | #12100d |
| text | #ecdfc6 | #c8cdd6, headings #eceff4 | #26221c | #eee6d3 |
| textMuted | #ab9c83 | #969eac | #4f493d | #b8ae98 |
| accent | #f2a93b | #e5c07b | #b23a24 | #bd4229, mark #e0664a |
| onAccent | #1d1914 | #21252b | #fff9ec | #fff9ec |
| done | #a9bb68 | #98c379 | #2f6b43 | #9cc88a |
| unresolved | #ee8163 | #e5c07b | #efb93f fill, #26221c mark | #efb93f fill, #26221c mark |
| selected tab | #1d1914 on #ecdfc6 | #e5c07b, 2pt underline | #f3eee1 on #26221c | #26221c on #eee6d3 |

One Dark Pro extras: heading #e8818a, open item #c678dd, person #61afef, number #d8a06c, current line #323842.

## Type (all SIL OFL, so they can be bundled)

- Warm terminal: IBM Plex Mono 400 and 600.
- One Dark Pro: JetBrains Mono 400 and 700.
- Beige desktop: Departure Mono 400 for titles, buttons and tabs. Its pixels are sharpest at multiples of 11pt. IBM Plex Sans 400 and 600 for notes.
- None of these has Japanese. Let iOS fall back to its system Japanese font, and check mixed titles on the phone.
- Sizes: body 15/22, small 13, section label 14, card title 19, screen title 27. Keep text scaling with the iPhone setting.

## Shape

- Warm terminal: radius 0, no shadows or gradients. Panels have a 1pt line border with the label sitting in the top border (label background = screen background, 10pt in, 6pt side padding), and an optional muted count at the right. The main panel uses accent for border and label. Panel padding 18 top, 14 sides and bottom, 18 between panels, 20 screen margin.
- Warm terminal buttons: 46pt high, radius 0, accent fill. Quiet buttons use surfaceRaised. Tab bar is text only with the selected tab inverted.
- One Dark Pro: radius 4 to 6, line numbers on the game page, tabs along the top.
- Beige desktop, light and dark: 2pt borders, radius 0, solid 3pt offset shadow, striped title bar on the main window only.

So a theme needs colors, fonts, radius, border width and a panel style, not just colors.

## Covers without box art

- Dithered pixel scenes at 56 by 75 cells, 4x4 Bayer matrix, four colors per scene and theme (table `P` in mockups.js). Scenes: door, light, peaks, trees. Pick by game ID as now.
- The title goes under the cover, never on it. In react-native-svg, merge same-color runs into one Path per color.
- Real cover art is shown as is, without dithering.

## Logo mark

Two pixel-edged bookmarks in accent, `mark` in mockups.js.

## Desktop in brown (proposed 2026-12-22, Mitch has not decided)

Mitch asked to see Desktop in the Warm terminal colors. The proposal is Desktop with beige as its light side and brown as its dark side, replacing the gray-brown. Picture: `3c-desktop-brown.png`. Fonts and shape are the same as Beige desktop.

background #1d1914, surface #2a231a, surfaceRaised and header #3b3022, tab bar #2a231a, line #7a6646, shadow #0b0906, text #ecdfc6, textMuted #ab9c83, accent #f2a93b, onAccent #1d1914, done #a9bb68, unresolved #ee8163 fill with a #1d1914 mark, selected tab #1d1914 on #ecdfc6. The main window has an accent border and title stripes. Covers use the Warm terminal palettes.

## iPhone Duo

Mitch wants the app to work on iPhone Duo. Picture: `4-iphone-duo.png`, closed and open, drawn at 466 by 678 and 951 by 669 points. Those sizes are [worked out by a developer](https://blakecrosley.com/blog/iphone-duo-for-developers) from screenshot sizes, not published by Apple, so never hard-code them.

- Closed: one column. Open: the Library on the left and the chosen game on the right, with the gap between them on the fold. Choose by available width, not by device.
- Opening or closing keeps the same game, scroll position and unsaved text.
- Apple moves the tab bar to the side when closed, and when open in landscape. Open in portrait keeps it at the bottom. Left and right safe areas differ, so read both. See [Apple's guidance](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo).
- [Expo's guide](https://expo.dev/blog/supporting-iphone-duo) says the system's own tabs (NativeTabs) move to the side by themselves and custom tab bars do not. It also says the side bar needs an 84 point inset. Native tabs can't be expected to match the drawn tab bar exactly.
- Half folded: keep both panes the same width and nothing across the middle.
