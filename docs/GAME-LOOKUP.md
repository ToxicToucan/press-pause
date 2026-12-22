# Game lookup

The player types a game's name, taps the right one, and the cover, genre, year and platform fill in. This is task M2-28. The server in `server/` is built and tested with made-up games. It has not talked to the real IGDB yet, because that needs Mitch's keys. The app does not use it yet.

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
      "year": 1986,
      "releases": [{ "platform": "Nintendo Entertainment System", "year": 1987 }],
      "genre": "platformer",
      "cover": { "small": "https://images.igdb.com/…", "large": "https://images.igdb.com/…" },
      "links": { "wiki": "https://…", "wikipedia": "https://…", "official": null }
    }
  ],
  "source": { "name": "IGDB.com", "url": "https://www.igdb.com" }
}
```

The values above are an example, not real IGDB data. `server/src/format.ts` is the exact format.

- There are at most 20 results: the exact title first, then titles that start with it, then the best known. Add-ons, packs, updates and special editions are left out. Mods, fan translations and remakes stay.
- `year`, `genre`, `cover`, a release's `year` and each link can be null. `results` and `releases` can be empty.
- `releases` has each platform once with its earliest year. When there are several, let the player pick.
- `genre` is one of the app's own genre keys.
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

- **IGDB** allows [4 requests a second and 8 at once](https://api-docs.igdb.com/#rate-limits) for all players together. A new search takes two or three, so about two new searches a second. Repeats come from the saved copy.
- **Cloudflare's free plan** allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/) and [the same for the part that saves searches](https://developers.cloudflare.com/durable-objects/platform/pricing/). Past that, lookups fail until midnight UTC.
- **Saved searches last 24 hours**, because Twitch's general terms limit some stored data to that. The partner page allows more. Check the partner agreement before raising it.
- The server keeps no logs of searches. Visitor addresses are counted in memory for a minute and never saved.
- The server's address can be found inside the app, so anyone could call it. The limit per address keeps one person from using up everyone's share. It would not stop a determined attack.

## Set it up (Mitch, once, on the PC)

Do this after the server's pull request is merged. Never paste the secret into a chat, a file or GitHub.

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
4. Press **Save and Deploy**. If it asks for a `workers.dev` name, pick any.

**3. Add the keys**

1. Open the new Worker, then **Settings**, then **Variables and Secrets**, then **Add**.
2. Add two entries with the type **Secret**: `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`.
3. Press **Deploy**.
4. Open the Worker's `workers.dev` address. It should say "Press Pause game lookup is ready."

Send that address in the project chat. It is not a secret.

Cloudflare and Twitch may word their buttons slightly differently. These steps come from their documentation, not from doing it.

## Still to do

- With keys: search for real games, including old, Japanese and regional ones, and check the matches, covers and genres.
- With keys: count how many games have a wiki link.
- Before anyone but Mitch uses it: apply for IGDB's [free commercial partnership](https://www.igdb.com/partners). IGDB counts an app that intends to earn money as commercial.
