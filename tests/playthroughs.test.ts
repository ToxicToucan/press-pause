import { blankEntry, goalsOf } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import { wholeGame } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { runTitle } from '@/domain/games/playthrough';
import { search } from '@/domain/journal/search';
import type { SessionDetails } from '@/domain/sessions/session';
import { openJournal, type Journal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const open = (where = path()) => openJournal(openNodeDriver(where), fakeTools());
const photo = { data: 'QUJD', width: 4, height: 3 };
const noOwner = { personId: null, placeId: null, entryId: null };
const wiki = {
  kind: 'wiki',
  url: 'https://wiki.example/tidewatch',
  label: 'Wiki',
  language: null,
  start: null,
} as const;
const replay = { kind: 'replay', name: null, keepLinks: false } as const;
const stop = (words: Partial<SessionDetails>): SessionDetails => ({
  place: null,
  doing: null,
  nextStep: null,
  accomplished: null,
  notes: null,
  playedAt: '2026-01-01T20:00:00.000Z',
  minutes: null,
  ...words,
});

/** A game with something of every kind in it, marked with a word that must not turn up elsewhere. */
async function played(journal: Journal) {
  const { games, entries, people, places, sessions, photos, links, maps } = journal;
  const { id: gameId } = await games.add({ title: 'Tidewatch' });
  const shells = await entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Canary shells',
    counter: { count: 17, target: 20, step: 1, unit: null, autoFinish: false },
  });
  const portrait = await photos.add(gameId, wholeGame, photo);
  const [{ pictureId }] = await photos.list(gameId);
  const person = await people.add(gameId, { ...blankPerson, name: 'Canary keeper' });
  await people.setPortrait(person, photoCode(pictureId));
  const place = await places.add(gameId, { name: 'Canary cove', parentId: null, notes: null });
  await maps.add(gameId, 'Canary map', photo);
  await journal.achievements.add(gameId, {
    title: 'Canary medal',
    icon: '🏆',
    notes: null,
    earnedOn: '2026-01-01',
    entryId: shells.id,
  });
  await sessions.add({ ...stop({ nextStep: 'Canary next', minutes: 90 }), id: sessions.newId(), gameId });
  await links.add(gameId, wiki, noOwner, true);
  await links.add(gameId, { ...wiki, label: 'Canary guide' }, { ...noOwner, personId: person }, false);
  await games.setStatus(gameId, {
    playState: 'beaten',
    story: 100,
    overall: 47.3,
    rating: { score: 90, as: 'stars' },
    review: 'Canary ending',
    finishedOn: '2026-01-01',
    wantsReplay: true,
    favorite: true,
  });
  await games.setNotes(gameId, 'My own page');
  return { gameId, shells: shells.id, portrait, person, place };
}

/** Everything the pages of one game are drawn from. */
const everything = async (journal: Journal, gameId: string) => {
  const { updatedAt, stateChangedAt, ...game } = (await journal.games.find(gameId))!;
  return {
    game,
    entries: await journal.entries.list(gameId),
    people: await journal.people.list(gameId),
    places: await journal.places.list(gameId),
    maps: await journal.maps.list(gameId),
    achievements: await journal.achievements.list(gameId),
    sessions: await journal.sessions.list(gameId),
    photos: await journal.photos.list(gameId),
    links: await journal.links.list(gameId),
    time: await journal.playTime.find(gameId),
    text: await readableCopy(journal, gameId),
  };
};

it('starts a blind replay and brings the first playthrough back exactly as it was', async () => {
  let journal = await open();
  const { gameId, shells } = await played(journal);
  const first = await everything(journal, gameId);
  expect(await journal.playthroughs.list(gameId)).toMatchObject([
    { kind: 'first', isCurrent: true, playMinutes: 90 },
  ]);

  await journal.playthroughs.start(gameId, replay);
  await journal.close();
  journal = await open();
  const blind = await everything(journal, gameId);
  for (const part of [
    'entries',
    'people',
    'places',
    'maps',
    'achievements',
    'sessions',
    'photos',
    'links',
  ] as const) {
    expect(blind[part]).toEqual([]);
  }
  expect(blind.game).toMatchObject({
    playState: 'playing',
    story: null,
    overall: null,
    review: null,
    finishedOn: null,
    wantsReplay: false,
    // Nothing gives the story away here, so these stay.
    rating: { score: 90, as: 'stars' },
    favorite: true,
    playMinutes: 90,
  });
  expect(await journal.games.findNotes(gameId)).toBe('My own page');
  expect(search(await journal.search.records(), 'canary')).toEqual([]);
  expect(await journal.entries.find(shells)).toBeNull();
  expect(await journal.entries.listPinned()).toEqual([]);
  expect(JSON.stringify([blind, await journal.photos.stored(), await journal.trash.list()])).not.toMatch(
    /canary/i,
  );

  const [before] = await journal.playthroughs.list(gameId);
  await journal.games.setStatus(gameId, { rating: { score: 20, as: 'stars' }, story: 5 });
  await journal.playthroughs.switchTo(before.id);
  const back = await everything(journal, gameId);
  const { text } = back;
  // The text also says that there is another one.
  expect(back).toEqual({ ...first, text });
  expect(text).toContain('Canary shells');
  expect(text).toContain("Others aren't in this text");
  const [, second] = await journal.playthroughs.list(gameId);
  await journal.playthroughs.switchTo(second.id);
  expect(await journal.games.find(gameId)).toMatchObject({
    rating: { score: 20, as: 'stars' },
    story: 5,
    review: null,
  });
  await journal.close();
});

it('brings links along only when asked, as copies, and keeps hidden ones hidden', async () => {
  const journal = await open();
  const { gameId } = await played(journal);
  const [main] = await journal.links.list(gameId);
  await journal.hidden.set(gameId, 'link', main.id, { parts: ['url'], label: 'Secret' });
  const { before } = await journal.playthroughs.start(gameId, { ...replay, keepLinks: true });
  const [copy, ...none] = await journal.links.list(gameId);
  expect(none).toEqual([]);
  expect(copy).toMatchObject({ isMain: true, url: '', hidden: ['url'] });
  await journal.links.edit(gameId, copy.id, { ...wiki, label: 'Changed' }, false);
  await journal.links.add(gameId, { ...wiki, label: 'New' }, noOwner, true);
  await journal.playthroughs.switchTo(before);
  const links = await journal.links.list(gameId);
  expect(links.map(({ label, isMain }) => [label, isMain])).toEqual([
    ['Wiki', true],
    ['Canary guide', false],
  ]);
  await journal.close();
});

it('adds up the time of every playthrough and shows each on its own', async () => {
  const journal = await open();
  const { gameId } = await played(journal);
  await journal.playTime.setTotal(gameId, 600);
  const { id, before } = await journal.playthroughs.start(gameId, replay);
  await journal.sessions.add({
    ...stop({ doing: 'Again', minutes: 30 }),
    id: journal.sessions.newId(),
    gameId,
  });
  const minutes = async () => (await journal.playthroughs.list(gameId)).map(({ playMinutes }) => playMinutes);
  const total = async () => (await journal.games.find(gameId))!.playMinutes;
  expect(await minutes()).toEqual([600, 30]);
  expect(await total()).toBe(630);
  expect((await journal.playTime.find(gameId)).otherMinutes).toBe(630);
  await journal.playTime.setTotal(gameId, 660);
  expect(await minutes()).toEqual([600, 60]);
  await journal.playthroughs.switchTo(before);
  expect(await total()).toBe(660);
  await journal.playthroughs.remove(id);
  expect(await total()).toBe(600);
  expect((await journal.playTime.find(gameId)).otherMinutes).toBe(600);
  await journal.playthroughs.restore(id, true);
  expect(await total()).toBe(660);
  expect((await journal.playthroughs.list(gameId))[1].isCurrent).toBe(true);
  await journal.close();
});

it('never carries an open session or its goals to another playthrough', async () => {
  const journal = await open();
  const { gameId, shells } = await played(journal);
  await journal.playTime.start(gameId, { picked: [shells], added: [] });
  await expect(journal.playthroughs.start(gameId, replay)).rejects.toThrow('A session is still open');
  await journal.playTime.pause(gameId);
  await expect(journal.playthroughs.start(gameId, replay)).rejects.toThrow('A session is still open');
  expect(await journal.playthroughs.list(gameId)).toHaveLength(1);
  await journal.playTime.end(gameId);
  expect(goalsOf(await journal.entries.list(gameId)).map(({ id }) => id)).toEqual([shells]);

  const { before } = await journal.playthroughs.start(gameId, replay);
  expect(goalsOf(await journal.entries.list(gameId)).map(({ id }) => id)).toEqual([]);
  await journal.playTime.start(gameId);
  await expect(journal.playthroughs.switchTo(before)).rejects.toThrow('A session is still open');
  await journal.playTime.end(gameId);
  await journal.playthroughs.switchTo(before);
  expect(goalsOf(await journal.entries.list(gameId)).map(({ id }) => id)).toEqual([shells]);
  await journal.close();
});

it('keeps half-written pages with the playthrough they were for', async () => {
  const journal = await open();
  const { gameId } = await played(journal);
  const { id: other } = await journal.games.add({ title: 'Red Relay' });
  await journal.drafts.set(`stop/${gameId}`, 'first');
  await journal.drafts.set(`stop/${other}`, 'other');
  const { id, before } = await journal.playthroughs.start(gameId, replay);
  expect(await journal.drafts.get(`stop/${gameId}`)).toBeNull();
  await journal.drafts.set(`stop/${gameId}`, 'second');
  await journal.playthroughs.switchTo(before);
  expect(await journal.drafts.get(`stop/${gameId}`)).toBe('first');
  await journal.playthroughs.switchTo(id);
  expect(await journal.drafts.get(`stop/${gameId}`)).toBe('second');
  expect(await journal.drafts.get(`stop/${other}`)).toBe('other');
  await journal.close();
});

it('hides again in a replay what was unlocked in the first', async () => {
  const journal = await open();
  const { gameId, shells } = await played(journal);
  await journal.hidden.set(gameId, 'entry', shells, { parts: ['text'], label: null });
  await journal.hidden.setShown('entry', shells, true);
  const { before } = await journal.playthroughs.start(gameId, replay);
  expect((await journal.hidden.find('entry', shells))?.isShown).toBe(false);
  await journal.playthroughs.switchTo(before);
  expect((await journal.hidden.find('entry', shells))?.isShown).toBe(true);
  await journal.close();
});

it('deletes a playthrough with everything in it, and nothing of the others', async () => {
  const journal = await open();
  const { gameId, person } = await played(journal);
  await journal.people.remove(person);
  await expect(journal.playthroughs.remove((await journal.playthroughs.list(gameId))[0].id)).rejects.toThrow(
    'only playthrough',
  );
  const { before } = await journal.playthroughs.start(gameId, { ...replay, name: 'No deaths' });
  // Something deleted in the other playthrough can come back, but isn't named.
  expect((await journal.trash.list()).map(({ title }) => title)).toEqual([
    'Character from another playthrough',
  ]);
  await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'Fresh' });
  const fresh = await journal.photos.add(gameId, wholeGame, photo);

  await journal.playthroughs.remove(before);
  expect(await journal.trash.list()).toMatchObject([
    { kind: 'run', title: 'First playthrough', gameTitle: 'Tidewatch' },
  ]);
  await journal.trash.restore('run', before);
  expect(await journal.playthroughs.list(gameId)).toMatchObject([{ isCurrent: false }, { isCurrent: true }]);
  await journal.playthroughs.remove(before);
  await journal.trash.erase('run', before);
  expect(await journal.playthroughs.list(gameId)).toMatchObject([{ name: 'No deaths', isCurrent: true }]);
  expect((await journal.entries.list(gameId)).map(({ text }) => text)).toEqual(['Fresh']);
  expect((await journal.photos.list(gameId)).map(({ id }) => id)).toEqual([fresh]);
  expect((await journal.photos.room()).count).toBe(1);
  // Then the whole game can go too.
  await journal.games.remove(gameId);
  await journal.trash.eraseAll();
  expect(await journal.games.list()).toEqual([]);
  await journal.close();
});

it('undoes a start, and puts the current one back when another is asked for', async () => {
  const journal = await open();
  const { gameId } = await played(journal);
  const first = await everything(journal, gameId);
  const { id, before } = await journal.playthroughs.start(gameId, replay);
  await journal.playthroughs.remove(id, before);
  expect(await everything(journal, gameId)).toEqual(first);
  await journal.close();
});

it('goes through a backup with every playthrough in it', async () => {
  const journal = await open();
  const { gameId } = await played(journal);
  const { before } = await journal.playthroughs.start(gameId, replay);
  await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'Fresh' });
  const text = await journal.backup.create();
  const second = await everything(journal, gameId);
  const other = await open(otherPath());
  await other.backup.restore(text);
  expect(await everything(other, gameId)).toEqual(second);
  await other.playthroughs.switchTo(before);
  expect((await other.entries.list(gameId)).map(({ text: words }) => words)).toEqual(['Canary shells']);
  expect(await other.photos.list(gameId)).toHaveLength(1);
  expect(await other.links.list(gameId)).toHaveLength(2);
  await other.close();
  await journal.close();
});

const at = "'2026-12-01T00:00:00.000Z'";
/** A journal as build 40 leaves it: one game with a playthrough, and one without. */
const build40 = `
  ${migrations.slice(0, 13).join('\n')}
  INSERT INTO pictures (id, data, width, height, created_at) VALUES ('pic', 'QUJD', 4, 3, ${at});
  INSERT INTO games (id, title, created_at, updated_at)
    VALUES ('g', 'Tidewatch', ${at}, ${at}), ('h', 'Red Relay', ${at}, ${at});
  INSERT INTO editions (id, game_id, created_at, updated_at) VALUES ('e', 'g', ${at}, ${at}), ('f', 'h', ${at}, ${at});
  INSERT INTO library_entries (game_id, play_state, overall, stars, review, extra_minutes, created_at, updated_at)
    VALUES ('g', 'beaten', 473, 9, 'Loved it', 120, ${at}, ${at}), ('h', 'playing', NULL, NULL, NULL, 0, ${at}, ${at});
  INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
    VALUES ('p', 'g', 'e', ${at}, ${at}, ${at});
  INSERT INTO entries (id, game_id, playthrough_id, kind, text, original_text, created_at, updated_at)
    VALUES ('n', 'g', 'p', 'note', 'Spider Faces', 'Spider Faces', ${at}, ${at});
  INSERT INTO photos (id, game_id, picture_id, created_at, updated_at)
    VALUES ('a', 'g', 'pic', ${at}, ${at}), ('b', 'h', 'pic', ${at}, ${at});
  INSERT INTO photos (id, game_id, picture_id, created_at, updated_at, deleted_at)
    VALUES ('c', 'g', 'pic', ${at}, ${at}, ${at});
  INSERT INTO links (id, game_id, kind, url, is_main, created_at, updated_at)
    VALUES ('l', 'g', 'wiki', 'https://wiki.example', 1, ${at}, ${at});
  PRAGMA user_version = 13;
`;

/** Half stars became a percentage in tenths. */
const inScores = ({ stars, ...row }: Record<string, unknown>) =>
  stars === undefined ? row : { ...row, score: stars && Number(stars) * 100 };

it('brings a journal from build 40 along without changing a row, and can then start a replay', async () => {
  const old = openNodeDriver(path());
  await old.exec(build40);
  const tables = [
    'games',
    'editions',
    'library_entries',
    'playthroughs',
    'entries',
    'photos',
    'links',
    'pictures',
  ];
  const rows = async (driver: typeof old, table: string) =>
    driver.all<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY rowid`, []);
  const before = await Promise.all(tables.map((table) => rows(old, table)));
  await old.close();

  const journal = await open();
  await journal.close();
  const upgraded = openNodeDriver(path());
  for (const [index, table] of tables.entries()) {
    const after = await rows(upgraded, table);
    expect(after).toHaveLength(before[index].length);
    after.forEach((row, line) => expect(row).toMatchObject(inScores(before[index][line])));
  }
  await upgraded.close();

  const again = await open();
  expect(await again.games.find('g')).toMatchObject({
    playState: 'beaten',
    overall: 47.3,
    rating: { score: 90, as: 'stars' },
    playMinutes: 120,
  });
  expect(await again.playthroughs.list('g')).toMatchObject([
    { id: 'p', kind: 'first', name: null, isCurrent: true },
  ]);
  expect(await again.playthroughs.list('h')).toEqual([]);
  expect((await again.photos.list('g')).map(({ id }) => id)).toEqual(['a']);

  await again.playthroughs.start('g', replay);
  expect(await again.photos.list('g')).toEqual([]);
  expect((await again.trash.list()).map(({ title }) => title)).toEqual(['Photo from another playthrough']);
  // A game nobody wrote about yet has its photos and progress moved into its first one.
  await again.playthroughs.start('h', replay);
  expect(await again.photos.list('h')).toEqual([]);
  const [first] = await again.playthroughs.list('h');
  await again.playthroughs.switchTo(first.id);
  expect((await again.photos.list('h')).map(({ id }) => id)).toEqual(['b']);
  await again.playthroughs.switchTo('p');
  expect((await again.entries.list('g')).map(({ text }) => text)).toEqual(['Spider Faces']);
  expect(await again.games.find('g')).toMatchObject({ review: 'Loved it', overall: 47.3, playMinutes: 120 });
  await again.close();
});

it('numbers playthroughs that would read the same', () => {
  const runs = [
    { id: 'a', kind: 'first', name: null },
    { id: 'b', kind: 'replay', name: null },
    { id: 'c', kind: 'replay', name: 'No deaths' },
    { id: 'd', kind: 'replay', name: null },
  ] as const;
  expect(runs.map((run) => runTitle(run, [...runs]))).toEqual([
    'First playthrough',
    'Replay',
    'No deaths',
    'Replay 2',
  ]);
});
