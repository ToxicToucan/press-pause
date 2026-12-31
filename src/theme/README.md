# The looks

Colors, fonts, edges, distances, and how much room there is.

**Why apart?** A theme changes the whole app at once. That only works when no page has a color of its own.

- `palettes.ts` has every theme: its colors, and how its edges are drawn, such as raised buttons or heavy lines. This is the file to change a color in.
- `themes.ts` knows which one is on, also when it follows the phone's light or dark setting.
- `index.tsx` hands all of it to the app, through `useTheme` and `useStyles`.
- `layout.ts` measures the room there is and says whether the page has one or two columns. It never asks which phone it is, because iPhone Duo changes its size while the app is open.
