import { readWorkbook } from '@/domain/files/xlsx';
import { readGlance } from '@/state/glance';
import { openJournal, type Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { createSpreadsheet } from '@/storage/spreadsheet';
import { unusedPicture } from '@/storage/games';
import { photoIdOf } from '@/domain/pictures/picture';
import type { SqlDriver } from '@/storage/database';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice, Player, see } from './player';

const path = useTemporaryJournalPath();

/** What leaves the app. */
async function send(journal: Journal) {
  return {
    obsidian: await obsidianExport(journal, 'Press Pause'),
    excel: readWorkbook(await createSpreadsheet(journal)),
    widget: await readGlance(journal),
    trash: await journal.trash.list(),
  };
}

/** The pictures the next start would throw away, and those that nothing points at when each code is read here. */
async function loosePictures(driver: SqlDriver) {
  const ids = async (sql: string) => (await driver.all<{ id: string }>(sql, [])).map(({ id }) => id);
  const codes = await ids(
    `SELECT cover AS id FROM games UNION SELECT banner FROM games UNION SELECT spine FROM games
     UNION SELECT portrait FROM people`,
  );
  const used = new Set<string | null>([
    ...codes.map(photoIdOf),
    ...(await ids('SELECT picture_id AS id FROM photos UNION SELECT picture_id FROM maps')),
  ]);
  return {
    dropped: await ids(`SELECT id FROM pictures WHERE ${unusedPicture} ORDER BY id`),
    unused: (await ids('SELECT id FROM pictures ORDER BY id')).filter((id) => !used.has(id)),
  };
}

const seeds = process.env.SEEDS ? Number(process.env.SEEDS) : 4;
const first = Number(process.env.FIRST_SEED ?? 1);

it.each(Array.from({ length: seeds }, (_, index) => first + index))(
  'stays whole and keeps its secrets whatever the player does, seed %i',
  async (seed) => {
    let time = Date.UTC(2026, 0, 1, 12);
    let count = 0;
    const tools = { now: () => new Date(time), newId: () => `id-${++count}`, digest };
    const { roll, ...rest } = dice(seed);
    const driver = openNodeDriver(path());
    const journal = await openJournal(driver, tools);
    const player = new Player(journal, { roll, ...rest }, () => {
      time += Math.floor(roll() * (roll() < 0.05 ? 10 * 3_600_000 : 600_000)) + 1;
    });
    try {
      for (let round = 0; round < 8; round++) {
        for (let step = 0; step < 40; step++) await player.step();
        expect(await driver.all('PRAGMA foreign_key_check', [])).toEqual([]);
        const { dropped, unused } = await loosePictures(driver);
        expect(dropped).toEqual(unused);

        const seen = await see(journal);
        const everything = JSON.stringify([seen, await send(journal)]);
        for (const { text, about } of await player.secrets()) {
          const at = everything.indexOf(text);
          if (at >= 0) throw new Error(`Leaks ${about}: ${everything.slice(at - 300, at + 60)}`);
        }

        const backup = await journal.backup.create();
        const other = await openJournal(openNodeDriver(`${path()}-${round}`), tools);
        await other.backup.restore(backup);
        expect(await see(other)).toEqual(seen);
        // The same as the other kind of file, which a journal with very many pictures gets.
        const large = { open: async () => openNodeDriver(`${path()}-${round}-large`) };
        await journal.backup.createLarge(large);
        expect(await other.backup.preview(large)).toMatchObject({ isSame: true });
        await other.backup.putBack(large);
        expect(await see(other)).toEqual(seen);
        await other.close();
      }
    } catch (error) {
      console.log(
        `seed ${seed}, ${
          error instanceof Error
            ? error.stack
                ?.split('\n')
                .filter((l) => l.includes('src/') || l.includes('tests/'))
                .slice(0, 6)
                .join('\n')
            : ''
        } last steps: ${player.done.slice(-12).join(', ')}`,
      );
      throw error;
    } finally {
      await journal.close();
    }
  },
  60_000,
);
