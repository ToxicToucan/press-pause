import { readFile } from '@/domain/files/vault-page';
import { openJournal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { makeVault } from './made-up-vault';
import { openNodeDriver } from './node-driver';
import { dice, Player, see } from './player';

const path = useTemporaryJournalPath();
const seeds = process.env.SEEDS ? Number(process.env.SEEDS) : 4;
const first = Number(process.env.FIRST_SEED ?? 1);

/** Writes, renames, moves, copies and deletes files as someone in Obsidian does. Returns the words it wrote. */
function useObsidian(vault: ReturnType<typeof makeVault>, roll: () => number, round: number): string[] {
  const written: string[] = [];
  const pick = <T>(list: T[]) => list[Math.floor(roll() * list.length)];
  for (let step = 0; step < 6; step++) {
    const pages = vault.names().filter((name) => !name.includes('(my changes'));
    if (pages.length === 0) break;
    const at = pick(pages);
    const { text } = vault.files.get(at)!;
    const token = `obsidian${round}x${step}x`;
    const folder = at.slice(0, at.lastIndexOf('/') + 1);
    const what = Math.floor(roll() * 7);
    if (what <= 1) vault.put(at, `${text}\n${token} at the end\n`);
    else if (what === 2) {
      const front = readFile(text).properties;
      vault.put(at, `${front}\n${token} on top\n${text.slice(front.length)}`);
    } else if (what === 3 && folder) vault.put(`${folder}New ${token}.md`, `words of ${token}`);
    else if (what === 4) vault.move(at, `${folder}Named ${token}.md`);
    else if (what === 5) vault.files.delete(at);
    else vault.put(`${folder}Copy ${token}.md`, text);
    if (what <= 3 && (what < 3 || folder)) written.push(token);
  }
  // Some of it was deleted again there.
  const left = [...vault.files.values()].map(({ text }) => text).join('\n');
  return written.filter((token) => left.includes(token));
}

it.each(Array.from({ length: seeds }, (_, index) => first + index))(
  'keeps every word on both sides, seed %i',
  async (seed) => {
    let time = Date.UTC(2026, 0, 1, 12);
    let count = 0;
    const tools = { now: () => new Date(time), newId: () => `id-${++count}`, digest };
    const { roll, ...rest } = dice(seed);
    const driver = openNodeDriver(path());
    const journal = await openJournal(driver, tools);
    const player = new Player(journal, { roll, ...rest }, () => {
      time += Math.floor(roll() * 600_000) + 1;
    });
    const vault = makeVault(() => journal);
    const texts = async () =>
      JSON.stringify([
        await driver.all('SELECT text FROM entries', []),
        await driver.all('SELECT name, notes FROM people', []),
        await driver.all('SELECT name, notes FROM places', []),
        await driver.all('SELECT text FROM thoughts', []),
        await driver.all('SELECT title, text FROM script_parts', []),
        await driver.all('SELECT notes FROM library_entries', []),
        [...vault.files.values()].map(({ text }) => text),
      ]);
    try {
      let deleted = 0;
      for (let round = 0; round < 6; round++) {
        for (let step = 0; step < 25; step++) await player.step();
        // Nothing was written in Obsidian, so nothing may change in the app.
        const before = await see(journal);
        const news = await vault.sync({ startsOver: true });
        expect(news.refused).toEqual([]);
        // What was written about a game that was deleted then can clash with the app once it is back.
        if (deleted === 0) expect(news.doubled).toBe(0);
        // What was written about a deleted game comes in once that game is back.
        if (!news.welcomed && !news.received && !news.doubled) expect(await see(journal)).toEqual(before);
        else expect(vault.names().join()).toMatch(/obsidian/i);

        // Copies that were made in Obsidian are the player's own.
        const ours = new Set((await journal.keptFiles.list()).map((file) => file.path));
        // They may have words of a page that was hidden only later.
        const isCopied = (name: string) => name.includes('Copy obsidian');
        // So may a note that kept what was written there, which has its name from then.
        const out = JSON.stringify(
          [...vault.files].filter(([name]) => ours.has(name) && !isCopied(name)),
        ).replaceAll(/[^"/|\[]* \(from Obsidian\)/g, '');
        for (const { text, about } of await player.secrets()) {
          const at = out.indexOf(text);
          if (at >= 0) throw new Error(`Leaks ${about}: ${out.slice(at - 300, at + 60)}`);
        }

        const written = useObsidian(vault, roll, round);
        for (let step = 0; step < 5; step++) await player.step();
        await vault.sync({ startsOver: true });
        const all = await texts();
        expect(written.filter((token) => !all.includes(token))).toEqual([]);
        await vault.sync({ startsOver: true });
        const last = await vault.sync({ startsOver: true });
        expect({ ...last, held: [], refused: [] }).toEqual({
          received: 0,
          arrived: [],
          welcomed: 0,
          doubled: 0,
          written: 0,
          held: [],
          refused: [],
          waiting: 0,
          isGone: false,
        });
        deleted = (await driver.all('SELECT id FROM games WHERE deleted_at IS NOT NULL', [])).length;
      }
    } catch (error) {
      if (error instanceof Error) error.message = `seed ${seed}: ${error.message}`;
      throw error;
    } finally {
      await journal.close();
    }
  },
  60_000,
);
