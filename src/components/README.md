# The parts

What pages are built from: buttons, boxes, lists, menus, the bookcase.

**Why apart?** So that all pages look and behave alike. A box opens, shuts and moves the same everywhere because it is the same box. When something is fixed in it, it is fixed on every page.

**How it is built**

- `ui` has the smallest parts, `page` has what every page is made of, and `touch` has holding and dragging. The other folders are about one subject each and are built from those three.
- A part gets what it shows from whoever uses it, and tells back what was tapped with a function such as `onPick`. Bigger ones, such as a box on a game's page, get only the ID and ask for the rest themselves.
- Styles are at the end of the file. Colors come from `useTheme` and distances from `src/theme`, never as numbers of their own, or a theme would stop working in one place.

**Before you make a new part,** look in `ui` and `page`. Two parts that look alike will grow apart, and then the app starts to feel like two apps.

**Start with** `ui/button.tsx`, then `page/panel.tsx`, then `journal/entries.tsx`.
