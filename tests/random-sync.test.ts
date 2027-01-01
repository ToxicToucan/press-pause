import { exchange, fetchPictures } from '@/state/sync/exchange';
import { makeSeal } from '@/state/sync/seal';
import { createServer } from '@/state/sync/server';
import { parseBackup } from '@/storage/backup';
import { unusedPicture } from '@/storage/games';
import { openJournal, type Journal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice, Player, see } from './player';
import { invite, openSyncServer } from './sync-server';

jest.mock('expo-crypto', () => jest.requireActual('./webcrypto'));

const path = useTemporaryJournalPath();
const seeds = process.env.SEEDS ? Number(process.env.SEEDS) : 4;
const firstSeed = Number(process.env.FIRST_SEED ?? 1);

/** Everything in a journal that should be the same everywhere. */
async function tablesOf({
  journal,
  driver,
}: {
  journal: Journal;
  driver: ReturnType<typeof openNodeDriver>;
}) {
  // One that nothing uses any more stays until that device starts again, for Undo.
  const unused = new Set(
    (await driver.all<{ id: string }>(`SELECT id FROM pictures WHERE ${unusedPicture}`, [])).map(
      ({ id }) => id,
    ),
  );
  const { tables, flaws } = parseBackup(await journal.backup.create());
  const same = Object.entries(tables).map(([table, rows]) => [
    table,
    rows
      .filter((row) => table !== 'pictures' || !unused.has(String(row.id)))
      .map((row) => {
        const { version: _, small: __, colors: ___, ...rest } = row;
        // One that isn't open keeps old values that nothing reads.
        if (table === 'playthroughs' && row.is_current) {
          for (const name of [
            'play_state',
            'story',
            'overall',
            'score',
            'score_as',
            'part_stars',
            'review',
          ]) {
            delete rest[name];
          }
          for (const name of ['finished_on', 'wants_replay', 'extra_minutes']) delete rest[name];
        }
        return JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
      })
      .sort(),
  ]);
  return { tables: Object.fromEntries(same) as Record<string, string[]>, flaws };
}

it.each(Array.from({ length: seeds }, (_, index) => firstSeed + index))(
  'keeps two devices the same and loses no words, whatever happens on both, seed %i',
  async (seed) => {
    let time = Date.UTC(2026, 0, 1, 12);
    const { roll, ...rest } = dice(seed);
    const server = openSyncServer();
    const seal = await makeSeal(new Uint8Array(16).fill(seed));
    const remote = createServer('https://sync.test', seal, server.fetch);
    await remote.start(invite);

    const devices = await Promise.all(
      ['a', 'b'].map(async (name) => {
        let count = 0;
        const driver = openNodeDriver(`${path()}-${name}`);
        const tools = { now: () => new Date(time), newId: () => `${name}-${++count}`, digest };
        const journal = await openJournal(driver, tools);
        const player = new Player(journal, { roll, ...rest }, () => {
          time += Math.floor(roll() * (roll() < 0.05 ? 10 * 3_600_000 : 600_000)) + 1;
        });
        // Each writes words of its own.
        player.prefix = name;
        await journal.sync.connect('secret');
        return { name, driver, journal, player };
      }),
    );
    const [a, b] = devices;
    try {
      for (let round = 0; round < 8; round++) {
        const copies = (await a.driver.all<{ name: string }>('SELECT name FROM maps', [])).flatMap(
          ({ name }) => (name.endsWith('(other version)') ? [name] : []),
        );
        for (const { player } of devices) for (let step = 0; step < 15; step++) await player.step();
        // What happened elsewhere meanwhile can take away what an Undo is about.
        for (const { player } of devices) player.forgetUndo();
        const before = await Promise.all(devices.map(({ driver }) => wordsIn(driver)));

        // Sometimes the other one gets in between.
        if (roll() < 0.5) server.before = async () => void (await exchange(b.journal.sync, remote));
        for (const { journal } of [a, b, a, b]) {
          expect((await exchange(journal.sync, remote)).done).toBe(true);
          expect(await fetchPictures(journal.sync, remote)).toBe(0);
        }
        expect(await a.journal.sync.changes()).toEqual([]);
        expect(await b.journal.sync.changes()).toEqual([]);

        const [one, other] = await Promise.all(devices.map(tablesOf));
        for (const table of Object.keys(one.tables)) {
          if (table === 'settings' || table === 'kept_files') continue;
          expect({ [table]: other.tables[table] }).toEqual({ [table]: one.tables[table] });
        }
        expect(one.flaws).toEqual([]);
        for (const { driver } of devices)
          expect(await driver.all('PRAGMA foreign_key_check', [])).toEqual([]);

        const after = await wordsIn(a.driver);
        // A word that both devices had before may have been replaced. One that only one had is new or on purpose.
        for (const [index, words] of before.entries()) {
          const lost = [...words.keys()].filter((word) => !after.has(word) && !known.has(word));
          // Of a note that someone deleted for good only the newest words are kept, not how it once began.
          if (lost.length && (await onlyFirstWords(lost, words, a.driver))) continue;
          if (lost.length)
            throw new Error(
              `Device ${index} lost ${lost.map((word) => words.get(word)).join(', ')} in round ${round}`,
            );
        }
        known = after;

        const seen = JSON.stringify(await see(a.journal));
        for (const { player } of devices) {
          for (const { text, about } of await player.secrets()) {
            // A copy from an earlier round is a map of its own by now, and hiding the other one leaves it.
            const isCopied = copies.some((name) => name.startsWith(text));
            if (!isCopied && seen.includes(text)) throw new Error(`Leaks ${about}`);
          }
        }
        expect(JSON.stringify(server.dump())).not.toMatch(/word[a-z]*\d+x/);
      }
    } catch (error) {
      console.log(
        devices.map(({ name, player }) => `${name}: ${player.done.slice(-15).join(', ')}`).join('\n'),
      );
      throw error;
    } finally {
      known = new Map();
      for (const { journal } of devices) await journal.close();
    }
  },
  60_000,
);

/** What was on both devices after the last time. */
let known = new Map<string, string>();

/** Every word the player wrote that is still anywhere in the journal, also in what was deleted. */
async function wordsIn(driver: ReturnType<typeof openNodeDriver>): Promise<Map<string, string>> {
  const tables = await driver.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sync_%' AND name NOT IN ('drafts', 'pictures')",
    [],
  );
  const words = new Map<string, string>();
  for (const { name } of tables) {
    for (const row of await driver.all(`SELECT * FROM "${name}"`, [])) {
      const text = JSON.stringify(row);
      for (const [word] of text.matchAll(/word[a-z]*\d+x/g)) words.set(word, `${name} ${text}`);
    }
  }
  return words;
}

/** Whether these words were only in the first version of notes that are gone, and their newest words are kept. */
async function onlyFirstWords(
  lost: string[],
  words: Map<string, string>,
  driver: ReturnType<typeof openNodeDriver>,
): Promise<boolean> {
  for (const word of lost) {
    const [table, ...json] = (words.get(word) ?? '').split(' ');
    if (table !== 'entries') return false;
    const { id, original_text: original, ...rest } = JSON.parse(json.join(' ')) as Record<string, unknown>;
    const isFirst = String(original).includes(word) && !JSON.stringify(rest).includes(word);
    const kept = await driver.all("SELECT 1 FROM kept_versions WHERE record_id = ? AND part = 'text'", [
      String(id),
    ]);
    if (!isFirst || kept.length === 0) return false;
  }
  return true;
}
