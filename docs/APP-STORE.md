# App Store draft

Everything here is a draft. Apple has test builds for Mitch's own iPhone, and nothing was submitted for review. Mitch joined the Apple Developer Program on 27 December 2026, and submitting is Mitch's decision. Sizes and limits were read from Apple's pages on 23 December 2026, so check them again before submitting.

## Price

$4.99 once, for everything, chosen by Mitch on 27 December 2026 as "$5 to start". No free version, subscription or purchases inside the app. It replaces the earlier idea of ten free games and a lifetime unlock.

- Apple keeps 15% in the [Small Business Program](https://developer.apple.com/app-store/small-business-program/), or 30% without it. Mitch has to enroll, after accepting the Paid Apps Agreement. The lower rate starts some weeks after Apple approves it.
- The price can change later. People who bought it keep it.

## Name

```
Press Pause – Game Journal
```

## Subtitle

```
Video Game Tracker & Backlog
```

## Promotional text

```
Come back to any game and know where you left off. Notes, to-dos, places, clues and a timer, all on your iPhone, with no account.
```

## Keywords

```
notes,diary,log,playtime,completion,checklist,library,collection,walkthrough,rpg,quest,timer,retro
```

## Description

```
You put a game down for a month. Now you're standing in a castle with a key, and no idea what it opens.

Press Pause remembers for you. Write down what you were doing, what you found and what you want to try next. When you come back, the recap puts it in front of you, in your own words.

WHILE YOU PLAY
• See where you were, pick a goal or two and tap Start session.
• Tap Press Pause when life gets in the way, and I'm done when you stop. A note at the end is up to you.
• Talk instead of typing. Your iPhone types it up, and no recording is kept.

A PAGE FOR EVERY GAME
• Notes, to-dos, checklists and counters.
• Places, characters, codes, items, mysteries, powers and puzzles, each in a tab of its own. Make your own tabs too.
• Link a clue to a door, a door to a key, and a key to the person who has it.
• Pin your notes on a map you add yourself.
• Or switch to Notepad mode and just write, with folders, headings, lists and links.

A LIBRARY THAT SAYS WHERE THINGS STAND
• Shelves for what you're playing, what's on hold, what's next and what's finished.
• Covers and banners from your own photos.
• Hours, stars, progress, collections and an Up next list.

NO SPOILERS, NOT EVEN YOUR OWN
• Hide a name, a note or a picture until you want to see it.

YOURS
• No account, no ads and no tracking. Your journal stays on your iPhone.
• Works offline. Only looking a game up, opening links and downloading a voice need internet.
• Back up everything to one file, whenever you like.

LOOKS LIKE AN OLD COMPUTER
• Nineteen themes, from beige plastic to midnight, in light and dark.
```

## Links

| What | Where |
|---|---|
| Privacy policy | https://toxictoucan.github.io/press-pause/privacy.html, made from `docs/PRIVACY.md` |
| Support | https://toxictoucan.github.io/press-pause/support.html, with presspausejournal@gmail.com, the same as `reportEmail` in `app.json` |
| Website | https://toxictoucan.github.io/press-pause/ |

GitHub hosts the pages for free as long as the repo is public. If it goes private again, they need another home first. Apple checks that they open.

## Categories and rating

- First category Entertainment, second category Productivity. Games is for games only.
- Age rating: every question about violence, language, gambling and so on is No. The app has no chat, no ads and no content made by others. Two answers need care. Links open in Apple's own browser over the app, a guide the player added opens its website or YouTube's player inside the app, so "Unrestricted web access" has to be looked at again before sending, and the player can write anything, but nobody else sees it.

## App privacy answers

- Does the app collect data? **Yes, while "Look it up" is on.** The title typed there goes to our server at Cloudflare, which asks IGDB for the game. The server uses a saved search again for 24 hours and then deletes it, usually within an hour. Cloudflare can restore that storage to any point in the past 30 days. Apple counts data as collected when it is kept for longer than it takes to answer the request, so "Data Not Collected" doesn't fit.
- Draft answer: **Search History**, used for **App Functionality**, **not linked to the user** and **not used for tracking**. The server saves the title and IGDB's answer, and no account, address or device with them.
- With sync on, a locked copy of the journal is kept on our server too. We can't read it, but Apple may still count it as collected (Other User Content, for App Functionality, linked to no one). Decide this with Apple's definitions before a version with `syncUrl` filled in is submitted.
- **Mitch has to check this answer before submitting**, against the server as it runs that day and [Apple's definitions](https://developer.apple.com/app-store/app-privacy-details/). Look in the Cloudflare dashboard that logs are still off, and check what Cloudflare and IGDB keep themselves. With an empty `lookupUrl` the lookup is off, and the answer can be Data Not Collected again.
- Report a problem opens an email that the player sends. Read what Apple says about support emails before answering, because the report has the phone model in it.
- The Photos album copies pictures from the app to the iPhone's own Photos, and only when the player turns it on. Nothing goes to us, so it adds nothing to the answers.
- Tracking: No.
- Encryption: only what iOS has built in, also for the sync, which locks the journal with Apple's CryptoKit. `usesNonExemptEncryption` is already false in `app.json`. Two small helpers of the sync, HKDF and HMAC, come from a package. They make keys and names and encrypt nothing. **Mitch has to check this answer against [Apple's questions](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations) before a version with sync goes out.**

## Where the app connects

| Where | When | What is sent |
|---|---|---|
| `press-pause-lookup.presspausejournal.workers.dev` | "Look it up" or "Look up a description" is tapped, or the lookup in Options, Descriptions is started | The title of the game, or of each game without a description. Kept as described under App privacy answers |
| `images.igdb.com` | A cover from the lookup is shown | A request for that picture |
| `huggingface.co` or `github.com`, and their file servers | A better voice is downloaded | A request for that file |
| The player's own email app | "Write the email" is tapped in Report a problem, and the player sends it | The report shown on that page |
| `www.google.com` | A search is tapped | The words of the search. For a note, those the player sees in the box first |
| Any web page | A link is tapped | Whatever that page asks a browser for |
| The website of a guide, inside the app | The player added it and taps it | Whatever that page asks a browser for |
| `www.youtube.com`, inside the app | A YouTube guide is tapped | Whatever YouTube's player asks for |

There are no analytics or crash reports, and the app writes nothing from the journal to the iPhone's log.

## Notes for Apple's reviewer

```
No account or sign-in is needed.

1. Open the app, tap Options, then "Add a sample game". It makes a made-up game with notes, a map, connected characters and a recap. "Show me around" on its page starts a short tour.
2. On the game's page, tap Start session, then Press Pause, then I'm done.
3. The recap shows at the top of the Journal tab. Listen reads it aloud, also while the iPhone is locked. That is why the app asks for background audio.
4. The microphone button in any text box types up speech on the device. Nothing is recorded or sent.
5. Options, Lock and privacy has a lock with Face ID or Touch ID. It is off by default, and the iPhone's passcode opens it too.
6. Options, Writing and listening, Photos album is off by default. Turned on, it asks for full access to Photos, because iOS lets an app make and find its own album only with that. It adds the pictures the player puts in the journal to that album. Choosing a picture uses the system picker and asks for nothing.
7. "Look it up" searches IGDB for a game's title. Besides that, only links, guides that are websites or videos, and downloading a better voice need internet. The rest works in airplane mode.
```

## Without the lookup

If IGDB hasn't answered by launch, the app goes out without "Look it up", and players type a title and add their own cover. The app then hides the button, the credit to IGDB and its line in Privacy by itself. In the texts here, change three things:

- Description: "Only opening links and downloading a voice need internet." in place of the line about looking a game up.
- Reviewer notes: start step 7 at "Only links, guides".
- App privacy: Data Not Collected, once Mitch has checked it.

## Signing and uploading

The `app-store` task of `.github/workflows/iphone-build.yml` builds the app, signs it with Apple's cloud signing and uploads it to App Store Connect. It needs no Mac of ours and no certificate file. It never submits anything for review. Without IGDB's partnership leave `lookup` off, and the build has no "Look it up". `commit` picks the commit Mitch tried, so what goes to TestFlight isn't whatever main holds that day. Macs with Xcode 27 can be taken for hours. When only the upload is left, start the task again with `archive` set to the ID of the run that built the app, and another kind of Mac signs and uploads that one. A finished app is kept for a day. The first build went to TestFlight on 28 December 2026. Each upload needs Mitch's yes. It starts with `scripts/check-store-key.py`, which asks Apple whether the key works and the App IDs are complete, and says in plain words what is off.

Mitch sets this up once:

1. At developer.apple.com, Certificates, Identifiers & Profiles, Identifiers: an App Group `group.com.toxictoucan.gamejournal`, then three App IDs with App Groups turned on and that group picked: `com.toxictoucan.gamejournal`, `com.toxictoucan.gamejournal.widgets` and `com.toxictoucan.gamejournal.share`.
2. In App Store Connect, Apps, New App: iOS, the name above, English (U.S.), the bundle ID without an ending, and `press-pause` as SKU.
3. In App Store Connect, Users and Access, Integrations: a team key with the Admin role, which cloud signing for the store needs. The `.p8` file downloads only once.
4. On GitHub, Settings, Environments: one called `app-store`, with only the branch `main` allowed, and in it the secrets `APP_STORE_KEY` (the whole text of the `.p8` file), `APP_STORE_KEY_ID`, `APP_STORE_ISSUER_ID` and `APPLE_TEAM_ID`.

The key can do nearly everything in the Apple account. It goes only into that GitHub secret, never in the repo, a chat or an email. If it ever gets out, revoke it on the page of step 3.

## Inviting testers

Mitch wants to invite people to TestFlight. Apple's rules, read on 28 December 2026:

| | Internal testers | External testers |
|---|---|---|
| Who | People with a role in Mitch's App Store Connect account | Anyone, by email or a public link |
| How many | 100 | 10,000 |
| Apple's review | None | The first build of each version is reviewed. Later ones may not need it |

- Mitch's first friend is an internal tester, which Mitch chose on 29 December 2026. So he gets builds without a review and needs none of the steps for external testers below. With automatic distribution on, every upload reaches him as well as Mitch.
- An internal tester has a role in the App Store Connect account. Give the smallest one that works, for this app only, and never Admin. Anyone who shouldn't see the account is an external tester.
- An internal group has to exist before the first external one.
- A build stops opening 90 days after its upload. Sending a newer one before that keeps everyone going, with their journal.
- For someone invited by email, Mitch sees the name and address. Someone who used the public link is anonymous. For both, Mitch sees the iPhone model, iOS version, and number of sessions and crashes. That comes from TestFlight, not from the app.
- Sources: [external testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/), [test information](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/), [what Mitch sees](https://developer.apple.com/help/app-store-connect/reference/testflight/testflight-tester-information/).

**Which build.** The same one for Mitch and the friends, once Mitch has tried it, with `commit` set to it and `lookup` on. Mitch decided on 29 December 2026 that a friend gets Look it up too, because the test is free and nothing is sold to them. IGDB hasn't answered yet, and by its own words an app that plans to make money can count as commercial before it sells. Mitch knows that. It's a choice for a few invited friends: before a public link, or anything that is sold, ask Mitch again and see Without the lookup.

**What Mitch does for external testers**, in App Store Connect, the app, TestFlight:

1. Test Information: paste the texts below, and fill in a name, phone number and email for Apple's reviewer. Only Apple sees those.
2. The + beside External Testing: make a group. Add Builds, pick the build, paste What to Test, and Submit Review.
3. After Apple approves it: Invite testers, with the friend's name and email. The friend gets an email, installs Apple's TestFlight app and accepts there. Someone who never had Press Pause has nothing to move.

Feedback email:

```
presspausejournal@gmail.com
```

Privacy policy:

```
https://toxictoucan.github.io/press-pause/privacy.html
```

Beta app description:

```
Press Pause is a video game journal. Write down where you were, what you found and what you want to try next, and it's waiting for you when you come back.

This is an early test version. Your journal stays on your iPhone, with no account. If you delete the app, the journal goes with it, so save a backup now and then: Options, Backup and restore. A test version also stops opening after 90 days, unless you've installed a newer one.
```

What to Test:

```
Add a game you're playing now. Type its title and tap Look it up to get the cover and details. Tap Start session before you play and I'm done when you stop. Then see if the recap helps you next time.

Also worth trying:
• Your shelves on Home. Tap a game to pick its box up, or hold it to move it.
• Notes, to-dos, characters and maps on a game's page.
• The microphone in any text box, and Listen, which reads the recap to you.
• Options, "Add a sample game" shows what a full page looks like.

Look it up doesn't know every game. If yours is missing, type it in and add your own cover.

Tell me what was confusing, what broke, and what you never used. Take a screenshot and share it as beta feedback, or use Report a problem in Options.
```

For the reviewer, use all of Notes for Apple's reviewer. In a build without the lookup, change step 7 as under Without the lookup. No sign-in is needed, so leave Sign-in required off.

## Moving Mitch's journal to the store's app

The app has these steps on a page: Options, Backup and restore, Move to the TestFlight app. Change both together.

The sideloaded app is signed by another team, so iOS doesn't update it to the one from TestFlight or the App Store. The old one has to be deleted first, and **deleting it deletes the journal**. So, in this order:

1. Install the newest sideloaded build over the old one, and save a full backup to Files. Keep a second copy somewhere else, such as on the PC.
2. Install the same IPA once more in the sideloading tool, with the identifier `com.toxictoucan.gamejournal.copy` and the name Press Pause Copy. It is a separate app with an empty journal, and the real one stays as it is.
3. Restore the backup in the copy, and compare games, notes, photos, maps and hours with the real one.
4. Only when it all matches: save one last backup, delete the old app, install from TestFlight and restore there. Keep the copy until the new one has been in use for a while.

## Screenshots

Apple asks for these today:

| Screen | Size | Needed |
|---|---|---|
| iPhone, medium | 1206 × 2622 or 1179 × 2556 | Yes |
| iPad 13-inch | 2064 × 2752 or 2048 × 2732 | No, `supportsTablet` is false |
| iPhone Duo, outer | 1398 × 2034 | From April 2027 |
| iPhone Duo, inner | 2007 × 2853 or 2853 × 2007 | From April 2027 |

Use made-up games and covers we drew ourselves. A real game's cover needs permission from its owner. Take them from the finished build, because the screens still change.

## Before submitting

- [ ] Mitch says go. Joining the Apple Developer Program is done, on 27 December 2026.
- [ ] Mitch accepted the Paid Apps Agreement in App Store Connect, Business, and filled in tax and bank details. Apple won't take a paid app without it.
- [ ] Mitch answered the trader question for the EU. A trader's address or P.O. box, phone number and email show on the store page there. Leaving the EU out avoids it.
- [ ] Mitch has IGDB's partnership, or the build is made with `lookup` off. Mitch has applied, and there is no answer yet on 27 December 2026. Without it, use the changes under Without the lookup. It can come back in an update.
- [ ] Mitch checks the App privacy answers against the server as it runs, and Cloudflare's logs are off.
- [ ] Mitch settles the name. A web search found no game journal called Press Pause. No trademark search has been done.
- [x] iPad: `supportsTablet` is false, because nobody has tested it on one. An iPad can still run it as an iPhone app. iPad support can be added after launch, but not taken away. Apple says iPhone Duo [doesn't need it](https://developer.apple.com/forums/thread/847945).
- [ ] The privacy and support links open for someone who is signed out.
- [ ] Run `scripts/credits.py`, so Options, About, Credits lists every package.
- [ ] The list of English words in Pokka's download has an origin that is clear, or it is swapped for the app's own list, or Pokka waits. It comes from Misaki, which says Apache 2.0 but not where its words are from.
- [ ] Apple takes a build with Pokka, which is a framework of its own inside the app.
- [ ] Every open line in `docs/TESTING.md` is checked on a real iPhone, with VoiceOver and with large text.
- [ ] The build is made with Mitch's signing, and has the same bundle ID.
- [ ] A backup from the last test build opens in it, following the steps above.
- [ ] Screenshots are taken from that build.

## Known issues

- A recap is only as good as the notes. It never fills in what is missing.
- Everything is in English.
- A backup is a file the player has to save. There is no sync between devices yet: it is built, and off while `syncUrl` in `app.json` is empty.
- Without a downloaded voice, how Listen sounds depends on the voices on the iPhone.
