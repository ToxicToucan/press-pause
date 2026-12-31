# The link

Between the journal and the pages, and between the app and the phone.

**Why apart?** Without it each page would have to know when to read again, what to do while it waits, and how to talk to files, voices and the microphone. Here that is worked out once.

**How it is built**

- `journal-query.ts` is the heart. A page asks a question with `useJournalQuery` and gets the answer. After every save it is asked again by itself. So no page ever has to tell another one that something changed.
- `records.ts` has a ready question for each thing in the journal, such as `useGame(id)`. `preferences.ts` has one for each setting. Look there before writing a new one.
- `undefined` means the answer is on its way, and `null` that there is none. A page shows nothing yet for the first, and "This is gone" for the second.
- `drafts.ts` keeps what is being typed, so a closed app loses nothing.
- `files`, `listen` and `pictures` talk to the phone, and `sync` to the server.

**Two files with almost the same name?** `sound-player.ts` is for phones and `sound-player.web.ts` for the browser and the PC app. Both offer the same functions. The build takes the right one, and the rest of the app never knows.

**What doesn't belong here:** how something looks, and what is allowed.
