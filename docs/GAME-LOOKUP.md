# Game lookup

The player types a game's name, taps the right one, and the cover, genre, year and platform fill in. This is task M2-28. The server in `server/` is online at `https://press-pause-lookup.presspausejournal.workers.dev` and answers from the real IGDB. Every merge to `main` updates it. The app does not use it yet.

## How it works

1. The app sends the typed name to our server, and nothing else. No account, no journal data.
2. The server answers from its own saved copy, or asks [IGDB](https://api-docs.igdb.com/).
3. The player taps a game. The app saves the details and downloads the cover straight from IGDB.

If anything fails, the player keeps typing by hand and gets the pixel art. The IGDB secret lives only in the host's secret settings, never in the app or this repo.

## What the app sends and gets

`GET /v1/games?q=castlevania`, sent when the player asks for it, not on every letter.

```json
{
  "results": [
    {
      "id": "igdb:1234",
      "title": "Castlevania",
      "alsoCalled": { "title": "Akumajou Dracula", "region": "Japan", "typed": false },
      "region": null,
      "year": 1986,
      "releases": [{ "platform": "Nintendo Entertainment System", "year": 1987 }],
      "genre": "platformer",
      "description": "A few sentences about it.",
      "developers": ["Konami"],
      "publishers": ["Konami"],
      "players": "1",
      "cover": { "small": "https://images.igdb.com/…", "large": "https://images.igdb.com/…" },
      "links": { "wiki": "https://…", "wikipedia": "https://…", "official": null }
    }
  ],
  "source": { "name": "IGDB.com", "url": "https://www.igdb.com" }
}
```

The values above are an example, not real IGDB data. `server/src/format.ts` is the exact format.

- There are at most 20 results: the exact title first, then games that have that title in another region, then titles that contain it, best known first. Mods come after the games they change. Add-ons, packs, updates and special editions are left out. Mods, fan translations and remakes stay.
- `alsoCalled` is one other title, or null: the one that was typed, or else one from another region in Latin letters. `typed` says which, and the app then keeps it as the game's title. `region` can be null. The US King's Field of 1995 is King's Field II in Japan, and without this both look alike.
- `region` is null for a game as a whole. A title from another region, or a region typed after the title, adds that region's release as a result of its own, with its title, cover, platforms and years. Its `id` ends in the region, as in `igdb:1234@japan`. Its cover is null when IGDB has none for that region, because another region's cover would be wrong. It is left out when IGDB has neither a cover nor dates for it, or when the game came out nowhere else.
- "Kings Field 2" also counts as "King's Field II". When no title has the words, a region at the end, such as JP or (Japan), is left out and the search runs again.
- Japanese writing matches without the spaces, dots and Roman numerals IGDB has, so キングスフィールド2 finds キングスフィールドII. Part of a title works too, and then up to three games get their regional release.
- `year`, `genre`, `cover`, a release's `year` and each link can be null. `results` and `releases` can be empty.
- `releases` has each platform once with its earliest year. When there are several, let the player pick.
- `genre` is one of the app's own genre keys.
- `description` is IGDB's summary, or null. One over 1,200 characters ends after a whole sentence. The server never asks for IGDB's `storyline`, because that tells the whole plot.
- `developers` and `publishers` have at most two names each and can be empty. IGDB doesn't say who published a game first, so the server puts companies that began after its release last, and those that also made it or are named in the summary first. `players` is text such as "1-4" or "1, 16 online", or null. IGDB often knows only that it is more than one, and then it says "1 or more".
- Installed apps depend on this format. Add to it, but never rename or remove anything under `/v1`.

Errors look like `{ "error": "busy" }`. The app can treat them all the same as being offline.

| Status | Error | Meaning |
|---|---|---|
| 400 | `bad_search` | Nothing to search for, or over 200 characters |
| 429 | `slow_down` | More than 30 requests in a minute from one address |
| 502 | `unavailable` | IGDB or Twitch failed or did not answer |
| 503 | `busy` | IGDB's shared limit is used up for now |
| 503 | `not_ready` | The Twitch keys are missing or wrong |

**Rules for the app:** never replace a cover the player picked, save the `id` with the game, and show "Game data from IGDB.com" with a link where people can find it.

## Run it on a computer

In the `server` folder, `npm ci` once, then `npm run sample`. It answers at `http://localhost:8787` with made-up games and needs no keys. Search for "lantern keep" for several matches, "zzz" for none, and "error" for a failure. `npm run check` runs the type check, the tests and a trial build.

## Limits, checked 22 December 2026

- **IGDB** allows [4 requests a second and 8 at once](https://api-docs.igdb.com/#rate-limits) for all players together. A new search takes two or three, up to five for other regions and Japanese writing, so about two new searches a second. Repeats come from the saved copy.
- **Cloudflare's free plan** allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/) and [the same for the part that saves searches](https://developers.cloudflare.com/durable-objects/platform/pricing/). Past that, lookups fail until midnight UTC.
- **Saved searches are used for 24 hours**, because Twitch's general terms limit some stored data to that. The partner page allows more. Check the partner agreement before raising it.
- **Then an alarm deletes them**, also when nobody searches any more (`server/src/store.ts`). It goes at most once an hour, so a search is gone within about 25 hours. If Cloudflare is late with an alarm or gives up on it, the next request sets it again. Searches from before there were alarms go after the first request to the new version, such as opening the server's address once.
- **Cloudflare can restore this storage** to [any point in the past 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), so a deleted search can stay in its recovery copies that long. The privacy texts say so.
- A saved search is the typed text in small letters with IGDB's answer, also when there was no match. Nothing says who asked. The Twitch sign-in is in the same table with its own time, and the cleanup leaves it alone.
- The server keeps no logs of searches. Visitor addresses are counted in memory for a minute and never saved.
- The server's address can be found inside the app, so anyone could call it. The limit per address keeps one person from using up everyone's share. It would not stop a determined attack.

## Set it up (Mitch, once, on the PC)

This was done on 22 December 2026. It stays here in case it has to be done again. Never paste the secret into a chat, a file or GitHub.

**1. Get the Twitch keys**

1. Sign in at [twitch.tv](https://www.twitch.tv) and turn on two-factor authentication in the security settings.
2. Open the [Twitch developer console](https://dev.twitch.tv/console) and register an application. Any unique name works. The redirect URL is `http://localhost` and the client type is **Confidential**.
3. Open **Manage**, press **New Secret**, and save the Client ID and Client Secret in a password manager.

**2. Put the server online**

1. Make a free account at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up). Stay on the free plan. If anything asks for payment, stop and ask.
2. Go to **Workers & Pages**, then **Create application**, then **GitHub**. When GitHub asks, give Cloudflare access to `press-pause` only.
3. Choose `press-pause` and use these settings:
   - Name: `press-pause-lookup`, exactly
   - Root directory: `server`, with no slash. It is called **Path** under **Advanced settings**
   - API token: **Create new token**, with any name. This is Cloudflare's own, not the Twitch key
   - Deploy command: leave it as `npx wrangler deploy`
   - Builds for other branches: off
4. Press **Save and Deploy**.
5. On **Workers & Pages**, change **Your subdomain** to something neutral. The first one is made from your email name. A new address takes about 5 minutes to work.

**3. Add the keys**

1. Open the new Worker, then **Settings**, then **Variables and Secrets**, then **Add**.
2. Add two entries. The keys are `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`, and the values come from Twitch. Tick **Secret** on both, or the next update erases them.
3. Press **Deploy**.
4. Open the Worker's `workers.dev` address. It should say "Press Pause game lookup is ready."

## Checked against the real IGDB, 22 December 2026

- 30 games typed by their usual names, from Tetris to Panzer Dragoon Saga: the right game came first every time, all 30 had a cover listed, 30 had a Wikipedia link, and 25 had a wiki link. The list leans toward known games, so expect less for obscure ones.
- New searches took about 0.6 seconds, and Japanese ones about 1.6.
- Punctuation, missing accents and Roman numerals work: "NieR:Automata", "Pokemon Emerald", "Final Fantasy 6".
- Not checked: whether the cover pictures load on the iPhone.

## Still to do

- The lookup screens in the app.
- Before anyone but Mitch uses it: apply for IGDB's [free commercial partnership](https://www.igdb.com/partners). IGDB counts an app that intends to earn money as commercial.
