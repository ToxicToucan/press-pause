# The pages

One file for each page. The path is the address: `game/[id]/recap.tsx` is `/game/12/recap`. `[id]` stands for any game, and a folder in round brackets isn't part of the address.

**Why so little in them?** A page only puts things together. It asks for what it shows, picks the parts, and says what happens after Save. The rules, the saving and the looks are further in, where other pages can use them too.

**Nearly every page reads the same, from top to bottom:**

1. What the address says, such as which game.
2. The questions to the journal, `useGame(id)` and others.
3. `if (!game) return <Screen />`: an empty page while the answers are on their way.
4. If it is hidden: `HiddenGate`, which asks before it shows.
5. What can be done here, such as `save` and `remove`.
6. `return` with what is on the page.

**A page with a form is in two halves.** The first waits for everything, and the second, `…Form`, has the boxes. That way the boxes are only made once what they start with is known. React keeps what a box started with, so a form that opened too early would stay empty.

**The three long ones** are Home (`(tabs)/index.tsx`), a game's page (`game/[id]/index.tsx`) and a map (`game/[id]/map.tsx`). The comment over each says in which order it goes.

`_layout.tsx` is around all pages. It opens the journal and says how each page comes in.
