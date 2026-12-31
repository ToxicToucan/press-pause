# The rules

What a note is, when a game counts as finished, how a recap is made. Plain functions: something goes in, an answer comes out, and nothing else changes.

**Why apart?** These are the ideas of the app, and they stay the same whether it runs on an iPhone, on Android or in a window on a PC. Without a screen or a database in the way, a rule can be read on one page and tested in a moment.

**What belongs here:** anything you could explain to somebody with pen and paper. **What doesn't:** React, SQL, the network and files. A function that depends on the time takes it as something it is given, so a test can pick the day.

**How to read a file.** The types come first and say what things look like. Then the lists, such as the play states. Then the functions, small ones before those that use them.

**Start with** `journal/entry.ts`, which has what a note may be, and `sessions/recap.ts`, which makes something new out of what is there. `tests` has the same rules as examples.
