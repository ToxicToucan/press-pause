# Website

The app's website: a front page, support and privacy. It isn't online yet.

- `src` has the words, the look and the scripts. `build.py` makes `site` from them, which is what goes online. Change `src`, never `site`.
- After a change, run `python3 website/build.py`. It also writes `preview/index.html`, all of it in one file to look at.
- The privacy page is made from `docs/PRIVACY.md`, with the part about the website from `src/privacy-site.md`. A test fails when `site` has an older text.
- Colors come from `docs/design/themes.json`.
- `pictures.js` takes new pictures from the app's browser preview, with made-up games. How is written at its top. It needs Playwright, and `build.py` then needs Pillow.
- Keep it honest: no price, guide or date until there is one. The jokes with console names, and the themes with someone else's name, stay out until those names are checked.
- The site keeps to its own privacy text: no cookies, no analytics, and nothing loaded from anywhere else.
