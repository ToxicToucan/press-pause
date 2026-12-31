# The journal

Everything the player wrote, in one SQLite database on the device. This is the only folder with SQL in it.

**Why apart?** What people wrote must never get lost. With one door to it, there is one place to check that a save is whole, that Undo works and that hidden things stay hidden. A page can't forget any of it, because a page never comes here by itself.

**How it is built**

- `journal.ts` opens the database and puts all the parts together into one `Journal`. That object is what the rest of the app gets.
- There is a file for each subject, all with the same shape: the row as the database has it, `to…` to turn a row into what the app uses, and `create…Repository` with everything that can be done with it. Know one and you know them all. The short one is `links.ts`.
- `database.ts` saves. `Database.transaction` makes everything inside it stick, or nothing. Every write goes through it.
- `migrations.ts` is how the tables came to be, step by step. A phone runs the steps it hasn't had yet. Never change one that has shipped, only add one at the end.
- `run-sql.ts` has the bits of SQL about playthroughs that many files need.

**What doesn't belong here:** what is allowed. Whether a note may be empty is a rule, so the file asks `src/domain` with a `parse…` function before it writes.
