import type { GameDetails } from '@/domain/games/game';
import {
  badges,
  clothesParts,
  countFinished,
  firstLook,
  hairParts,
  hatParts,
  heldParts,
  isOpenAt,
  levelFor,
  outfitParts,
  surpriseLook,
  toLook,
  unlockedAt,
  type Look,
} from '@/domain/app/player';
import { artWidth, artHeight, inInks, paint, withRim } from '@/domain/app/player-art';
import { sayFinished } from '@/components/library/finished-game';
import { openJournal, type Journal } from '@/storage/journal';
import { migrations, migrate } from '@/storage/migrations';
import { Database } from '@/storage/database';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice } from './player';

const path = useTemporaryJournalPath();
let journal: Journal;
beforeEach(async () => {
  journal = await openJournal(openNodeDriver(path()), fakeTools());
});
afterEach(() => journal.close());

const add = async (title: string, genre?: GameDetails['genre']) =>
  (await journal.games.add({ title, genre })).id;
const set = (id: string, playState: 'playing' | 'onHold' | 'beaten' | 'notStarted') =>
  journal.games.setStatus(id, { playState });
const finish = async (title: string, genre?: GameDetails['genre']) => {
  const id = await add(title, genre);
  await set(id, 'playing');
  await set(id, 'beaten');
  return id;
};
const earned = async () => (await journal.player.read()).earned;

describe('levels', () => {
  it('take 1, 2, 3, 4 and then 5 games each', () => {
    const starts = [0, 1, 3, 6, 10, 15, 20, 25];
    expect(starts.map((count) => levelFor(count).level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(levelFor(14)).toEqual({ level: 5, into: 4, of: 5 });
  });

  it('get old games as a head start up to level 5', () => {
    expect(levelFor(countFinished({ played: 0, before: 80 })).level).toBe(5);
    expect(countFinished({ played: 3, before: 80 })).toBe(13);
  });

  it('say what they bring', () => {
    expect(unlockedAt(5)).toEqual(['Knight outfit', 'Crown']);
    expect(sayFinished(1)).toBe('Level 2! New: Racer outfit, Lantern.');
    expect(sayFinished(8)).toBe('2 more games to level 5.');
  });
});

describe('a finished game', () => {
  it('counts once, stays when the game changes, and goes with Undo', async () => {
    const id = await finish('Tidewatch');
    expect(await journal.player.finished()).toEqual({ played: 1, before: 0 });
    await journal.games.undoState(id, 'playing');
    expect(await journal.player.finished()).toEqual({ played: 0, before: 0 });

    await set(id, 'beaten');
    await set(id, 'playing');
    await set(id, 'beaten');
    expect(await journal.player.finished()).toEqual({ played: 1, before: 0 });
    // Only the second time is undone, and it was finished before that.
    await journal.games.undoState(id, 'playing');
    expect(await journal.player.finished()).toEqual({ played: 1, before: 0 });
  });

  it('counts again in another playthrough, also when the first one began later', async () => {
    const id = await finish('Tidewatch');
    await journal.entries.add({ gameId: id, kind: 'note', text: 'Credits' });
    await set(id, 'playing');
    await set(id, 'beaten');
    expect((await journal.player.finished()).played).toBe(1);
    await journal.playthroughs.start(id, { kind: 'replay', name: null, keepLinks: false });
    await set(id, 'beaten');
    expect((await journal.player.finished()).played).toBe(2);
    expect(await earned()).toContain('encore');
  });

  it('is a head start when it was never played here', async () => {
    await set(await add('Old one'), 'beaten');
    expect(await journal.player.finished()).toEqual({ played: 0, before: 1 });
  });

  it('is a head start too when many games are changed at once, and Undo takes them out', async () => {
    const ids = [await add('Tidewatch'), await add('Emberfall')];
    for (const id of ids) await set(id, 'playing');
    const takeBack = await journal.many.change(ids, { playState: 'beaten' });
    expect(await journal.player.finished()).toEqual({ played: 0, before: 2 });
    await takeBack();
    expect(await journal.player.finished()).toEqual({ played: 0, before: 0 });
  });

  it('still counts after the game is deleted for good', async () => {
    const id = await finish('Tidewatch');
    await journal.games.remove(id);
    await journal.trash.erase('game', id);
    expect((await journal.player.finished()).played).toBe(1);
  });

  it('never counts in the sample game', async () => {
    const id = await addSampleGame(journal);
    await set(id, 'beaten');
    expect(await journal.player.finished()).toEqual({ played: 0, before: 0 });
  });
});

describe('badges', () => {
  it('stay once they are kept', async () => {
    const ids = [];
    for (const genre of ['rpg', 'puzzle', 'racing', 'horror', 'rpg', 'action'] as const)
      ids.push(await finish(genre, genre));
    expect((await earned()).sort()).toEqual(['firstFinish', 'mixedBag']);
    await journal.player.keepBadges();
    for (const id of ids) {
      await journal.games.remove(id);
    }
    expect((await earned()).sort()).toEqual(['firstFinish', 'mixedBag']);
  });

  it('see a game that was on hold', async () => {
    const id = await add('Tidewatch');
    await set(id, 'onHold');
    await set(id, 'playing');
    expect(await earned()).toEqual([]);
    await set(id, 'beaten');
    expect(await earned()).toContain('secondWind');
  });

  it('have names of their own', () => {
    expect(new Set(badges.map(({ id }) => id)).size).toBe(badges.length);
  });
});

it('keeps the level, badges and look in a backup', async () => {
  await finish('Tidewatch');
  await journal.settings.set('playerLook', JSON.stringify({ ...firstLook, outfit: 'chef' }));
  await journal.player.keepBadges();
  const backup = await journal.backup.create();
  const before = await journal.player.read();
  const other = await openJournal(openNodeDriver(`${path()}-2`), fakeTools('other'));
  await other.backup.restore(backup);
  expect(await other.player.read()).toEqual(before);
  await other.close();
});

it('counts what an older journal had finished', async () => {
  const driver = openNodeDriver(`${path()}-old`);
  const db = new Database(driver);
  await migrate(db, migrations.slice(0, 28));
  const at = '2026-01-01T12:00:00.000Z';
  await driver.exec(`
    INSERT INTO games (id, title, created_at, updated_at, deleted_at) VALUES
      ('a', 'Played', '${at}', '${at}', NULL), ('b', 'Old', '${at}', '${at}', NULL),
      ('c', 'Playing', '${at}', '${at}', NULL), ('d', 'Deleted', '${at}', '${at}', '${at}'),
      ('s', 'Sample', '${at}', '${at}', NULL);
    INSERT INTO library_entries (game_id, play_state, created_at, updated_at) VALUES
      ('a', 'beaten', '${at}', '${at}'), ('b', 'beaten', '${at}', '${at}'), ('c', 'playing', '${at}', '${at}'),
      ('d', 'beaten', '${at}', '${at}'), ('s', 'beaten', '${at}', '${at}');
    INSERT INTO state_changes (id, game_id, was, state, source, changed_at) VALUES
      ('1', 'a', 'playing', 'beaten', 'hand', '${at}'), ('2', 'b', 'notStarted', 'beaten', 'hand', '${at}');
    INSERT INTO settings (key, value, updated_at) VALUES ('sampleGame', 's', '${at}');
  `);
  const old = await openJournal(driver, fakeTools('old'));
  expect(await old.player.finished()).toEqual({ played: 1, before: 1 });
  await old.close();
});

describe('the look', () => {
  it('reads what was saved and leaves out what it does not know', () => {
    expect(toLook(null)).toEqual(firstLook);
    expect(toLook('not json')).toEqual(firstLook);
    expect(toLook('null')).toEqual(firstLook);
    expect(toLook('{"outfit":"dragon","hair":"bob","body":99,"color":2}')).toEqual({
      ...firstLook,
      hair: 'bob',
      color: 2,
    });
  });

  it('only surprises with what is unlocked, and always dressed', () => {
    const { roll } = dice(7);
    for (let turn = 0; turn < 300; turn++) {
      const look = surpriseLook(1, roll);
      expect(toLook(JSON.stringify(look))).toEqual(look);
      expect(look.clothes).not.toBe('none');
      const options = [
        outfitParts.find(({ id }) => id === look.outfit)!,
        hatParts.find(({ id }) => id === look.hat)!,
        clothesParts.find(({ id }) => id === look.clothes)!,
        heldParts.find(({ id }) => id === look.held)!,
      ];
      expect(options.every((option) => isOpenAt(option, 1))).toBe(true);
    }
  });

  it('is a picture of its own for every choice, with nothing cut off at the sides', () => {
    const all: Look[] = [
      ...outfitParts.map(({ id }) => ({ ...firstLook, outfit: id })),
      ...hairParts.slice(1).map(({ id }) => ({ ...firstLook, hair: id })),
      ...hatParts.slice(1).map(({ id }) => ({ ...firstLook, hat: id })),
      ...clothesParts.filter(({ id }) => id !== 'tee').map(({ id }) => ({ ...firstLook, clothes: id })),
      ...heldParts.slice(1).map(({ id }) => ({ ...firstLook, held: id })),
    ];
    const drawn = all.map((look) => JSON.stringify(paint(look)));
    expect(new Set(drawn).size).toBe(all.length);
    for (const look of all) {
      for (const pose of ['stand', 'wave', 'cheer'] as const) {
        const cells = withRim(paint(look, pose), '#ffffff');
        expect([cells.length, cells[0].length]).toEqual([artHeight + 2, artWidth + 2]);
        const colors = new Set(cells.flat().filter(Boolean));
        for (const color of colors) expect(color).toMatch(/^#[0-9a-f]{6}$/);
        expect(new Set(inInks(paint(look, pose), ['#000000', '#ffffff'], 'two').flat()).size).toBe(3);
      }
    }
  });
});
