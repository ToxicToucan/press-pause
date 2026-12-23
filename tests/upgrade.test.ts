import { cropOf, photoIdOf } from '@/domain/picture';
import { openJournal } from '@/storage/journal';
import { latestSchemaVersion, migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const at = "'2026-12-01T00:00:00.000Z'";

it('brings a journal from format 7 along, photos and counters included', async () => {
  const old = openNodeDriver(path());
  await old.exec(`
    ${migrations.slice(0, 7).join('\n')}
    INSERT INTO pictures (id, data, width, height, created_at) VALUES ('pic', 'QUJD', 4, 3, ${at});
    INSERT INTO games (id, title, cover, created_at, updated_at)
      VALUES ('g', 'Tidewatch', 'photo:pic@0.5,0.25,1.5', ${at}, ${at});
    INSERT INTO editions (id, game_id, platform, created_at, updated_at) VALUES ('e', 'g', 'Switch', ${at}, ${at});
    INSERT INTO library_entries (game_id, play_state, overall, stars, created_at, updated_at)
      VALUES ('g', 'playing', 473, 9, ${at}, ${at});
    INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
      VALUES ('p', 'g', 'e', ${at}, ${at}, ${at});
    INSERT INTO entries (id, game_id, playthrough_id, kind, text, original_text, count, pinned, created_at, updated_at)
      VALUES ('n', 'g', 'p', 'todo', 'Shells', 'Shells', 17, 1, ${at}, ${at});
    PRAGMA user_version = 7;
  `);
  await old.close();

  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  expect(latestSchemaVersion).toBe(8);
  const [game] = await journal.games.list();
  expect(game).toMatchObject({
    platform: 'Switch',
    playState: 'playing',
    overall: 47.3,
    stars: 4.5,
    collectionIds: [],
    queuePosition: null,
    hidesProgress: false,
  });
  expect(cropOf(game.cover)).toEqual({ x: 0.5, y: 0.25, zoom: 1.5 });
  expect(await journal.games.findPhoto(photoIdOf(game.cover)!)).toMatchObject({ data: 'QUJD' });
  const [entry] = await journal.entries.listPinned();
  expect(entry).toMatchObject({ text: 'Shells', counter: { count: 17 }, steps: [], reminders: [] });
  expect((await journal.entries.addToCount('n', 1)).after.counter.count).toBe(18);
});
