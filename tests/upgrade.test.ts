import { cropOf, photoIdOf } from '@/domain/pictures/picture';
import { goalsOf } from '@/domain/journal/entry';
import { sittingPlays } from '@/domain/sessions/play-time';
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
  expect(latestSchemaVersion).toBe(40);
  const [game] = await journal.games.list();
  expect(game).toMatchObject({
    platform: 'Switch',
    playState: 'playing',
    overall: 47.3,
    rating: { score: 90, as: 'stars' },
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

it('takes the goals of build 163 along: all of an open session, and what is left of the last one', async () => {
  const old = openNodeDriver(path());
  const day = (at: number) => `'2026-12-0${at}T10:00:00.000Z'`;
  const todo = (id: string, game: string, done = 'NULL', deleted = 'NULL') =>
    `INSERT INTO entries (id, game_id, playthrough_id, kind, text, original_text, done_at, deleted_at, created_at, updated_at)
       VALUES ('${id}', '${game}', 'p-${game}', 'todo', '${id}', '${id}', ${done}, ${deleted}, ${day(1)}, ${day(1)});`;
  const sitting = (id: string, game: string, start: number, end: string, goals: string[]) =>
    `INSERT INTO sittings (id, game_id, playthrough_id, started_at, ended_at, created_at, updated_at)
       VALUES ('${id}', '${game}', 'p-${game}', ${day(start)}, ${end}, ${at}, ${at});
     ${goals.map((goal) => `INSERT INTO sitting_goals (sitting_id, entry_id) VALUES ('${id}', '${goal}');`).join('\n')}`;
  await old.exec(`
    ${migrations.slice(0, 35).join('\n')}
    ${['open', 'ended', 'none']
      .map(
        (
          game,
        ) => `INSERT INTO games (id, title, created_at, updated_at) VALUES ('${game}', '${game}', ${at}, ${at});
          INSERT INTO library_entries (game_id, created_at, updated_at) VALUES ('${game}', ${at}, ${at});
          INSERT INTO editions (id, game_id, platform, created_at, updated_at) VALUES ('e-${game}', '${game}', 'PC', ${at}, ${at});
          INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
            VALUES ('p-${game}', '${game}', 'e-${game}', ${at}, ${at}, ${at});`,
      )
      .join('\n')}
    ${todo('open-now', 'open')} ${todo('done-now', 'open', day(5))} ${todo('from-before', 'open')} ${todo('never', 'open')}
    ${sitting('s1', 'open', 2, day(3), ['from-before'])} ${sitting('s2', 'open', 4, 'NULL', ['open-now', 'done-now'])}
    ${todo('left', 'ended')} ${todo('done', 'ended', day(3))} ${todo('older', 'ended')} ${todo('binned', 'ended', 'NULL', day(6))}
    ${sitting('s3', 'ended', 1, day(2), ['older'])} ${sitting('s4', 'ended', 2, day(4), ['left', 'done', 'binned'])}
    ${sitting('s5', 'ended', 5, day(6), [])}
    ${todo('plain', 'none')}
    PRAGMA user_version = 35;
  `);
  await old.close();
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const of = async (game: string, since?: string) =>
    goalsOf(await journal.entries.list(game), since)
      .map(({ id }) => id)
      .sort();
  const { sitting: now } = await journal.playTime.find('open');
  expect(await of('open', now!.startedAt)).toEqual(['done-now', 'open-now']);
  expect(await of('ended')).toEqual(['left']);
  await journal.entries.restore('binned');
  expect(await of('ended')).toEqual(['binned', 'left']);
  expect(await of('none')).toEqual([]);
  // Nothing went: every other one still is a to-do.
  const texts = async (game: string) => (await journal.entries.list(game)).map(({ id }) => id).sort();
  expect(await texts('open')).toEqual(['done-now', 'from-before', 'never', 'open-now']);
  expect(await texts('ended')).toEqual(['binned', 'done', 'left', 'older']);
  await journal.close();
});

it.each([
  [
    '-',
    'journal,places,-people,photos,links,-stops,rating,status',
    '-stops,journal,places,-people,photos,links,rating,status',
  ],
  [
    '',
    'journal,places,people,photos,links,stops,rating,-status',
    'stops,journal,places,people,photos,links,rating,-status',
  ],
  [
    'own',
    'status,journal,places,people,photos,links,stops,rating',
    'status,journal,places,people,photos,links,stops,rating',
  ],
])(
  'puts the recap above the journal unless the page was put in order by hand (%s)',
  async (_, saved, expected) => {
    const old = openNodeDriver(path());
    await old.exec(`
    ${migrations.slice(0, 8).join('\n')}
    INSERT INTO settings (key, value, updated_at) VALUES ('gameSections', '${saved}', ${at});
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', ${at}, ${at});
    INSERT INTO library_entries (game_id, play_state, sections, created_at, updated_at)
      VALUES ('g', 'playing', '${saved}', ${at}, ${at});
    PRAGMA user_version = 8;
  `);
    await old.close();

    const { settings, games, close } = await openJournal(openNodeDriver(path()), fakeTools());
    expect(await settings.get('gameSections')).toBe(expected);
    expect((await games.find('g'))?.sections).toBe(expected);
    await close();
  },
);

it.each([
  ['-stops,journal,places,-people', '-person'],
  ['stops,journal,-places,people', '-place'],
  ['stops,journal,-places,-people', '-place,-person'],
  ['stops,journal,places,people', null],
])('keeps places and characters hidden as tabs (%s)', async (saved, expected) => {
  const old = openNodeDriver(path());
  await old.exec(`
    ${migrations.slice(0, 9).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', ${at}, ${at});
    INSERT INTO library_entries (game_id, play_state, sections, created_at, updated_at)
      VALUES ('g', 'playing', '${saved}', ${at}, ${at});
    PRAGMA user_version = 9;
  `);
  await old.close();
  const { games, close } = await openJournal(openNodeDriver(path()), fakeTools());
  expect((await games.find('g'))?.tabs).toBe(expected);
  await close();
});

it('turns a timer that was on into an open session, short breaks included', async () => {
  const ago = (hours: number) => `'${new Date(Date.now() - hours * 3_600_000).toISOString()}'`;
  const old = openNodeDriver(path());
  await old.exec(`
    ${migrations.slice(0, 8).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', ${at}, ${at}), ('h', 'Hollow', ${at}, ${at});
    INSERT INTO editions (id, game_id, created_at, updated_at) VALUES ('e', 'g', ${at}, ${at}), ('f', 'h', ${at}, ${at});
    INSERT INTO library_entries (game_id, created_at, updated_at) VALUES ('g', ${at}, ${at}), ('h', ${at}, ${at});
    INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
      VALUES ('p', 'g', 'e', ${at}, ${at}, ${at}), ('q', 'h', 'f', ${at}, ${at}, ${at});
    INSERT INTO plays (id, game_id, playthrough_id, started_at, ended_at, created_at, updated_at) VALUES
      ('old', 'g', 'p', ${ago(50)}, ${ago(49)}, ${at}, ${at}),
      ('near', 'g', 'p', ${ago(3)}, ${ago(2)}, ${at}, ${at}),
      ('on', 'g', 'p', ${ago(1)}, NULL, ${at}, ${at}),
      ('done', 'h', 'q', ${ago(30)}, ${ago(29)}, ${at}, ${at});
    PRAGMA user_version = 8;
  `);
  await old.close();

  const { playTime, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const time = await playTime.find('g');
  expect(sittingPlays(time).map(({ id }) => id)).toEqual(['near', 'on']);
  expect(time.plays).toHaveLength(3);
  expect((await playTime.find('h')).sitting).toBeNull();
  expect(await playTime.openGames()).toEqual(['g']);
  await close();
});

it('names a script from before there could be several, and lets another one be started', async () => {
  const old = openNodeDriver(path());
  await old.exec(`
    ${migrations.slice(0, 31).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', ${at}, ${at});
    INSERT INTO library_entries (game_id, play_state, created_at, updated_at) VALUES ('g', 'playing', ${at}, ${at});
    INSERT INTO scripts (id, game_id, kind, created_at, updated_at) VALUES ('s', 'g', 'essay', ${at}, ${at});
    INSERT INTO script_parts (id, game_id, script_id, title, text, position, created_at, updated_at)
      VALUES ('a', 'g', 's', 'Hook', 'The lights go out.', 1, ${at}, ${at});
    PRAGMA user_version = 31;
  `);
  await old.close();
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  expect((await journal.scripts.find('g')).script).toEqual({
    id: 's',
    kind: 'essay',
    name: 'Video essay',
    parts: [{ id: 'a', title: 'Hook', text: 'The lights go out.' }],
  });
  await journal.scripts.start('g', 'blank');
  expect((await journal.scripts.find('g')).scripts.map(({ name }) => name).sort()).toEqual([
    'Script',
    'Video essay',
  ]);
});
