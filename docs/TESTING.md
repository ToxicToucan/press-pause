# Testing Press Pause

## Automatic checks

`npm run check` runs the type check, the linter and the tests. The storage tests use real SQLite files in a temporary folder, so they cover restarts, upgrades and failed saves.

## Two different meanings of "offline"

Expo Go is a shell. It downloads the app from your PC each time the app starts, so a cold start in airplane mode fails in Expo Go even when the app itself is fine. That is a limit of this way of testing, not of the app.

| Check | In Expo Go now | In our own build later |
|---|---|---|
| Notes survive closing and reopening the app, PC reachable | Yes | Yes |
| Adding and reading with no connection, app already open | Yes | Yes |
| Cold start in airplane mode | **Cannot be tested** | Yes, the code is inside the app |

Record a cold start in airplane mode only against our own build, never against Expo Go. M0-09 asks for the demo in airplane mode: in Expo Go, open the app first, then turn airplane mode on, and list the cold start as still to check.

## Where the journal lives

In Expo Go, the journal belongs to this phone, this project's `slug` and this PC. Any of these starts an empty journal:

- deleting Expo Go from the phone
- running the project from a different PC, or deleting the `.expo` folder in your Windows user folder
- changing `slug` in `app.json`

The last two hide the old journal rather than erase it. Treat M0 notes as test notes until basic backup (M1-69) exists.

## iPhone checks

### M0-01 and M0-02

1. Open the app from the QR code. The amber pause mark and "Pick up where you left off." appear.
2. Add two games.
3. Swipe the app away, open it again from Expo Go. Both games are still there.
4. With the app open, turn on airplane mode and turn off Wi-Fi. Add a third game. It saves.
5. Turn the connection back on, close and reopen. All three games are there.
6. In More, try each look. Close and reopen, and the one you picked is still in use.
7. Turn the phone sideways while adding a game. The text you typed stays.
