# Sync

The journal on all of the player's devices. Read this before touching the sync, accounts, or how anything is stored.

**Where it stands:** built, and off. Nothing shows in the app while `syncUrl` in `app.json` is empty. Mitch decided on 29 December 2026: first only between Mitch's own devices, linked with a code. An email login, a password of its own for the journal and a monthly subscription come before it is sold. The app always works without any of it.

## The idea

- **The journal on the device is the real one.** The server only helps two devices to say the same. Everything works offline, and syncs later.
- **Nothing written may be lost.** When the same words changed on two devices, one version is in the journal and the other waits in "Changed on two devices" until the player picks.
- **The server can't read anything.** Each record is locked on the device. The server sees boxes with names that mean nothing, how large they are and when they change.
- **No clocks.** A device's time can be wrong, so it never decides what is newer. The server numbers each change instead.

## How it works

| Part | Where |
|---|---|
| Putting two versions of a record together | `src/domain/sync/merge.ts` |
| Which tables travel, and which columns hold words or belong together | `src/storage/sync-tables.ts` |
| What changed here, and taking in what changed elsewhere | `src/storage/sync.ts` |
| Rules of the journal that two devices can break together, such as two running timers | `src/storage/sync-repair.ts` |
| Words that wait for the player | `src/storage/sync-kept.ts` |
| Locking | `src/state/sync/seal.ts` |
| Talking to the server | `src/state/sync/server.ts` |
| One round: take in, put together, send | `src/state/sync/exchange.ts` |
| When it runs, joining, turning off | `src/state/sync/sync.ts` |
| The page | `src/app/sync.tsx`, `src/components/sync` |
| The server | `sync` |

**Finding changes.** `sync_rows` keeps how each record was when both sides last agreed, and its number on the server. What is different now is a change. So no write in the app has to know about the sync, and a new column travels by itself.

**Sending.** A change says which number it was made to. When the server has a newer one, it refuses, and the device takes that in first, puts both together and sends the result.

**Putting together.** Three versions are compared: how it was, how it is here, how it is there. A value that changed on one side is taken from there. When both changed it:

- words: the server's stays and the other one is kept for the player. A long page that only grew on both sides gets both ends.
- anything else: the server's stays.
- `together` in `sync-tables.ts` names values that only make sense as one, such as the place of a card on a board.
- a map drawn on both sides becomes two maps. One that was drawn on comes back when the other side deleted it forever, unless its whole game is gone.
- new words win over Deleted. Delete forever wins over new words, but those are kept for the player.
- counts are never added up, because nobody knows whether both counted the same thing.
- of two running timers the one that started last goes on, and the other ends when that one started, so no minute counts twice.

**Pictures** go by themselves before the record that shows them, and come after it, covers first. They never change, so there is nothing to put together.

**Settings.** `settings.ts` says for each whether it goes `everywhere` or stays `here`. What depends on a screen, a voice or a folder of one device stays.

**Open pages.** Nothing comes in under a page that is being written on (`src/state/pages-being-written.ts` and drafts). It waits until that is closed.

**A restored backup** stops the sync until the player says which journal counts. Otherwise an old backup would take new notes away on every device.

## The code and the keys

The code is a random secret of 128 bits as 28 letters and numbers, two of them to notice a typing mistake. From it come four things: which journal it is, what opens it on the server, the key for the names and the key for the content. The words these are made with are in `seal.ts` and can never change. The server only keeps a hash of what opens a journal.

The secret is in the journal's database on the device, in `sync_state`. It is in no backup and no copy. Whoever has the code can read and change everything, and nobody can bring it back when it and all devices are gone.

A device can't be shut out by itself yet. Until then: delete the synced copy and start a new one.

## What comes before it is sold

This is prepared, and none of it is built.

| | How it fits |
|---|---|
| **Email login** | An account knows which journal is its own. The account opens the journal on the server. The secret still locks it. Only `mayStart` and what checks the token in `sync/src/answer.ts` change, and nothing in the app's storage |
| **A password for the journal** | The secret gets locked with the password and kept with the account, so a new device needs the login and the password and no code. A forgotten password can't be reset by us. The code stays as the spare key |
| **Subscription** | `mayStart` asks whether the account pays. When it ends, the server stops taking changes and still hands everything out for a while. The app itself never locks anything |
| **Profile** | The name (`profileName`) and the pixel player are settings that sync already. Showing them to others would be a copy the player chooses to publish, never the locked one |
| **Android** | The same app and database. `expo-crypto` locks the same way there. Test it with an iPhone on the other side |
| **Windows** | It is the web build of the same app. It needs a content policy that lets it reach the server. It can't keep a copy of the journal aside yet, and the page says so |
| **More room** | Each journal is an object of its own at Cloudflare. Pictures can move to R2 behind the same addresses |

Sending login emails needs an outside service, and R2 needs a payment card. Ask Mitch before any account, cost or deploy.

## Rules

- **Never sync Mitch's real journal before Mitch has seen it work and said so.**
- Installed apps depend on `/v1`. Add to it, never rename or remove anything.
- A new table goes in the backup list, and then it syncs. Give a column with words a place in `words`. `tests/sync.test.ts` lists every column with text that isn't one, and fails when a new one is missing.
- A column with a usual value has to be `NOT NULL`, or empty and usual look the same.
- **Migrations run on each device by itself.** Two devices have to come out with the same rows, so a new row gets an ID made from what it belongs to, such as `first-<game>`, never a random one.
- Each box says which journal format it came from. An older app stops and asks for an update when it meets a newer one. A newer app reads older boxes as they are, so a migration that renames or changes a column also has to change those in `server.ts` when they come in. Nothing does that yet, because there was no need.
- Something that may only be there once, across records, goes in `repairJournal` in `sync-repair.ts`.
- After a change run `SEEDS=30 npx jest tests/random-sync`, a few times with another `FIRST_SEED` beside each other. It uses two devices in random order and checks that both end up the same, with nothing written lost.

## Limits, checked 29 December 2026

- [Cloudflare's free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) stops at 100,000 requests and 100,000 written rows a day **for the whole account, so the game lookup would stop too**. One journal may therefore write 60,000 rows a day, about 30,000 changed records. Past that the app says that the rest follows tomorrow.
- It has 5 GB for everything and 1 GB for each journal. One journal may use 900 MB, pictures included.
- An open app asks once a minute, so about 1,400 requests a day if it is never closed.
- That is plenty for Mitch and a few others, not for customers. The paid plan starts at $5 a month.

## Try it on a computer

In `sync`, `npm ci` once, then `npm start`. It answers at `http://localhost:8787`, and the invite word is `try`. Start the app with `EXPO_PUBLIC_SYNC_URL=http://localhost:8787 npm run web`, and open it in a second browser or a private window as the other device. Everything stays on the computer.

## Set it up (Mitch, once, on the PC)

Not done yet. It costs nothing and is the same as for the game lookup, with another folder. The lookup isn't touched.

1. At [dash.cloudflare.com](https://dash.cloudflare.com) go to **Workers & Pages**, then **Create application**, then **GitHub**, and choose `press-pause`.
2. Use these settings:
   - Name: `press-pause-sync`, exactly
   - Root directory: `sync`, with no slash. It is called **Path** under **Advanced settings**
   - Deploy command: leave it as `npx wrangler deploy`
   - Builds for other branches: off
3. Press **Save and Deploy**.
4. Open the new Worker, then **Settings**, then **Variables and Secrets**, then **Add**. The key is `INVITE`. The value is a word you make up, long enough that nobody guesses it. Tick **Secret**, and press **Deploy**. Never put the word in a chat, a file or GitHub.
5. Open the Worker's `workers.dev` address. It should say "Press Pause sync is ready."

Then its address goes into `syncUrl` in `app.json`, and the next build has Sync in Options. Try it with a second journal first, not the real one.

## Left out, for now

- A QR code to link a device, because typing or copying the code works everywhere.
- A list of devices, and taking one out.
- Older versions of a note.
- Changes that show at once on the other device. It looks once a minute.
- iCloud, because Android has none. Google Drive, because its terms want a written yes for an app's backups. Sync over the home Wi-Fi only.
