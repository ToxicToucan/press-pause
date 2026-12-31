# Looks, room and tabs

Read this before changing how something looks, how pages use their room, or the tabs. The colors themselves are in [THEMES.md](../design/THEMES.md).

## Colors, fonts and sizes

Theme colors in the app are in `src/theme/palettes.ts`, fonts and shapes in `style.ts`. Notes and lists use Fusion Pixel, at 16 or 20 only, or IBM Plex Mono when `easyText` is on. Take text sizes from `useTheme().type`. Saved theme IDs never change.

## The four main tabs

The app has four tabs: Home, Quick add, Player and Options, named in `src/config/main-tabs.ts`. Mitch chose them. Their routes are `/`, `/inbox`, `/player` and `/more`, and those never change. Player goes away with its switch. Home holds the library, with Now playing, Pinned and Up next above the shelves. Notes (`(tabs)/inbox.tsx`) is a big text box with a game and a category under it, picked by `FilingRows`, and what has no game yet is listed below.

To-do there shows the same `GoalFields` as + To-do, both optional. A note, or a line without a game, can't hold steps or a count, so `goalWords` saves them as text and the page says so first. Its box opens over the page like every large one, with the game, the kind and Save in one row on top (`WritingRow`). Rows are never squeezed: where they don't fit, the page scrolls. An untouched page starts with the game from `useSessionGame`.

Once something is typed or picked, nothing on it may change by itself.

## The strip on iPhone Duo

On iPhone Duo the tabs sit in the strip that holds the clock, when iOS puts the clock at the side. Tabs are `TopTabs` with swiping turned off, which Mitch chose so a sideways swipe is free for the boxes, and `tab-bar.tsx` places itself outside the pager. Both kinds of tabs are a `TabBox`. `StripBack` is the Back button at the end of the strip, and `BackLink` puts itself there on pushed pages.

Where there is no strip, the way out is at the top left on every page, also up close (Put back), and nothing else goes there. A large photo is the exception: its Close stays at the bottom, because Mitch wants the photo to have the room. Forms have Cancel there. Mitch wants the end of the strip only for Back, on every page: it closes what is open first, such as a box up close, a window that fills the page or another bookcase than All games. After that Quick add and Options go to Home, and Home itself leaves it empty. What opens over a page says so with `useStripBack(close, isOpen)`, and `FullWindow` does it by itself. Selecting and moving have Done instead, so a slip can't lose the picks.

Last game floats under Options with the room of one button between them, where Mitch circled it.

## How long that strip is

The clock strip on iPhone Duo gets longer when another app has a live activity. `modules/clock-strip` says how far it reaches, and `useClockHeight` passes it on. Never use a fixed number there.

## The library beside a game

`besideFor` in `layout.ts` says when the library fits beside a game. `BesideList` then gives the page less room, so use `usePageSize`, never the window, for anything drawn on a game's page.

## Covers with another shape

A cover whose shape is far from the frame shows whole on a blurred copy. `showsWhole` in `picture.ts` decides, and the player's Fit or Fill is a fourth part of the picture code.

## Text that may not fit

Text on one line that may not fit is a `SlidingText`, not an `AppText` with `numberOfLines`, because Mitch prefers that to "...". It slides by once when it comes into sight, or when `touched`, and rests again. `title-queue.ts` lets one slide after another, and the same words only once while the app is open. A list calls `showNextSoon` while it scrolls. With Reduce Motion nothing slides. Outside a page, use `SlidingTextOverPages`.

## Colors from the cover

A game's page can take its colors from the cover, off by default (`pageColors` in settings, `library_entries.page_colors` for one game). `src/theme/cover-colors.ts` has the rules, and `InPageColors` wraps every route under `/game/[id]`. A photo's two colors are kept in `pictures.colors` and left out of backups, because they can be read again.
