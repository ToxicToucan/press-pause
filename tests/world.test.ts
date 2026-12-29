import {
  afterCount,
  describeCount,
  fraction,
  noCounter,
  parseCount,
  parseTarget,
} from '@/domain/journal/counter';
import { blankPerson, searchPeople } from '@/domain/world/person';
import { placePath, placeTree } from '@/domain/world/place';
import { buildRecap } from '@/domain/sessions/recap';
import { openJournal, type Journal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));

async function withGame() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  return { journal, gameId };
}

const paths = async (journal: Journal, gameId: string) => {
  const places = await journal.places.list(gameId);
  return placeTree(places).map(({ place }) => placePath(place.id, places));
};

describe('places', () => {
  it('makes places as they are typed and keeps two East Halls apart', async () => {
    const { journal, gameId } = await withGame();
    const add = (text: string, place: string) =>
      journal.entries.add({ gameId, kind: 'discovery', text, place });
    const first = await add('Statue', 'Castle > First floor > East Hall');
    const second = await add('Painting', 'castle > Second floor > East Hall');
    await add('Rug', 'First floor > east hall');
    expect(await paths(journal, gameId)).toEqual([
      'Castle',
      'Castle › First floor',
      'Castle › First floor › East Hall',
      'Castle › Second floor',
      'Castle › Second floor › East Hall',
    ]);
    expect(first.placeId).not.toBe(second.placeId);
    // Saying only "East Hall" could mean either, so it asks.
    await expect(add('Vase', 'East Hall')).rejects.toThrow('more than one East Hall');
    expect(await journal.entries.list(gameId)).toHaveLength(3);
    await journal.close();
  });

  it('carries a new name to everything there, and refuses circles', async () => {
    const { journal, gameId } = await withGame();
    const { id, placeId } = await journal.entries.add({
      gameId,
      kind: 'note',
      text: 'Dusty',
      place: 'Mill > Attic',
    });
    const mill = (await journal.places.list(gameId)).find(({ name }) => name === 'Mill')!;
    await journal.places.edit(gameId, mill.id, { name: 'Old mill', parentId: null, notes: 'Creaks' });
    expect((await journal.entries.find(id))?.place).toBe('Old mill › Attic');
    await expect(
      journal.places.edit(gameId, mill.id, { name: 'Old mill', parentId: placeId, notes: null }),
    ).rejects.toThrow('inside itself');
    await expect(
      journal.places.add(gameId, { name: 'old MILL', parentId: null, notes: null }),
    ).rejects.toThrow('already');
    await journal.close();
  });

  it('can change a place whose outer place is deleted, and puts it back inside on restore', async () => {
    const { journal, gameId } = await withGame();
    const { placeId } = await journal.entries.add({
      gameId,
      kind: 'note',
      text: 'Dusty',
      place: 'Mill > Attic',
    });
    const attic = (await journal.places.list(gameId)).find(({ id }) => id === placeId)!;
    await journal.places.remove(attic.parentId!);
    await journal.places.edit(gameId, attic.id, { name: 'Loft', parentId: attic.parentId, notes: 'Dark' });
    await journal.places.restore(attic.parentId!);
    expect((await journal.places.list(gameId)).find(({ id }) => id === placeId)).toMatchObject({
      name: 'Loft',
      parentId: attic.parentId,
      notes: 'Dark',
    });
    await journal.close();
  });

  it('keeps what was written when a place is deleted, and links it again on restore', async () => {
    const { journal, gameId } = await withGame();
    const { id, placeId } = await journal.entries.add({ gameId, kind: 'note', text: 'Dusty', place: 'Mill' });
    await journal.places.remove(placeId!);
    expect(await journal.entries.find(id)).toMatchObject({ text: 'Dusty', place: null, placeId: null });
    await journal.places.restore(placeId!);
    expect((await journal.entries.find(id))?.place).toBe('Mill');
    await journal.close();
  });

  it('puts leads from rooms inside the stopping place under "here"', async () => {
    const { journal, gameId } = await withGame();
    await journal.entries.add({
      gameId,
      kind: 'discovery',
      text: 'Safe',
      discoveryType: 'puzzle',
      place: 'Castle > Study',
    });
    await journal.entries.add({
      gameId,
      kind: 'discovery',
      text: 'Boat',
      needsReturn: true,
      place: 'Harbor',
    });
    await journal.sessions.add({
      id: 's',
      gameId,
      place: 'castle',
      doing: null,
      nextStep: null,
      accomplished: null,
      notes: null,
      playedAt: '2026-01-01T20:00:00.000Z',
      minutes: null,
    });
    const { sections } = buildRecap(await journal.sessions.list(gameId), await journal.entries.list(gameId));
    const texts = (id: string) =>
      sections.find((section) => section.id === id)?.lines.map(({ text }) => text);
    expect(texts('here')).toEqual(['Safe']);
    expect(texts('elsewhere')).toEqual(['Boat']);
    await journal.close();
  });
});

describe('people', () => {
  it('finds Spider Faces by nickname, official name and alias after a restart', async () => {
    const first = await open('a');
    const { id: gameId } = await first.games.add({ title: 'Lantern Hollow' });
    await first.people.add(gameId, {
      ...blankPerson,
      kind: 'group',
      name: 'Spider Faces',
      officialName: 'Maison Arachné',
      aliases: ['蜘蛛の家', ' ', '蜘蛛の家'],
      place: 'Village',
    });
    await first.close();
    const second = await open('b');
    const people = await second.people.list(gameId);
    for (const typed of ['spider', 'arachne', '蜘蛛', 'MAISON'])
      expect(searchPeople(people, typed)).toHaveLength(1);
    expect(searchPeople(people, 'baker')).toEqual([]);
    expect(people[0].aliases).toEqual(['蜘蛛の家']);
    expect(await paths(second, gameId)).toEqual(['Village']);
    await second.close();
  });

  it('remembers a group someone left', async () => {
    const { journal, gameId } = await withGame();
    const guild = await journal.people.add(gameId, { ...blankPerson, kind: 'group', name: 'Guild' });
    const knight = await journal.people.add(gameId, { ...blankPerson, name: 'Knight', groupIds: [guild] });
    const find = async () => (await journal.people.list(gameId)).find(({ id }) => id === knight);
    await journal.people.edit(gameId, knight, { ...blankPerson, name: 'Knight' });
    expect(await find()).toMatchObject({ groupIds: [], formerGroupIds: [guild] });
    await journal.people.edit(gameId, knight, { ...blankPerson, name: 'Knight', groupIds: [guild] });
    expect(await find()).toMatchObject({ groupIds: [guild], formerGroupIds: [] });
    await journal.close();
  });

  it('shares one goal between two people', async () => {
    const { journal, gameId } = await withGame();
    const other = await journal.games.add({ title: 'Tidewatch' });
    const baker = await journal.people.add(gameId, { ...blankPerson, name: 'Baker' });
    const miller = await journal.people.add(gameId, { ...blankPerson, name: 'Miller' });
    const stranger = await journal.people.add(other.id, { ...blankPerson, name: 'Stranger' });
    const goal = await journal.entries.add({
      gameId,
      kind: 'todo',
      text: 'Bring flour',
      personIds: [baker, miller],
    });
    await journal.entries.setDone(goal.id, true);
    expect(await journal.entries.list(gameId)).toHaveLength(1);
    const after = await journal.entries.edit(goal.id, { ...goal, personIds: [miller] });
    expect(after).toMatchObject({ text: 'Bring flour', personIds: [miller] });
    expect(after.doneAt).not.toBeNull();
    await expect(journal.entries.edit(goal.id, { ...goal, personIds: [stranger] })).rejects.toThrow(
      'no longer',
    );
    await journal.people.remove(miller);
    expect((await journal.entries.find(goal.id))?.personIds).toEqual([]);
    await journal.people.restore(miller);
    expect((await journal.entries.find(goal.id))?.personIds).toEqual([miller]);
    await journal.close();
  });
});

describe('counters', () => {
  it('keeps the count while the total changes', async () => {
    const { journal, gameId } = await withGame();
    const start = { ...noCounter, count: 17, unit: 'spiders' };
    const goal = await journal.entries.add({ gameId, kind: 'todo', text: 'Gold spiders', counter: start });
    expect(describeCount(goal.counter)).toBe('17 spiders');
    for (const [count, target, shown] of [
      [17, 100, '17 of 100 spiders'],
      [34, 100, '34 of 100 spiders'],
      [34, 20, '34 of 20 spiders'],
      [34, null, '34 spiders'],
    ] as const) {
      const edited = await journal.entries.edit(goal.id, { ...goal, counter: { ...start, count, target } });
      expect(describeCount(edited.counter)).toBe(shown);
    }
    await journal.close();
  });

  it('counts every fast tap, stops at zero, and finishes and reopens itself', async () => {
    const { journal, gameId } = await withGame();
    const counter = { ...noCounter, count: 1, target: 3, autoFinish: true };
    const { id } = await journal.entries.add({ gameId, kind: 'todo', text: 'Bottles', counter });
    await journal.entries.addToCount(id, -5);
    const [, , last] = await Promise.all([1, 1, 1].map((n) => journal.entries.addToCount(id, n)));
    expect(last.after).toMatchObject({ finishedItself: true, counter: { count: 3 } });
    expect(last.after.doneAt).not.toBeNull();
    await journal.entries.putBack(id, last.before);
    expect(await journal.entries.find(id)).toMatchObject({ doneAt: null, counter: { count: 2 } });
    await journal.entries.addToCount(id, 1);
    expect((await journal.entries.addToCount(id, -1)).after.doneAt).toBeNull();
    await journal.close();
  });

  it('leaves a tick the player made alone', () => {
    const counter = { ...noCounter, count: 1, target: 3, autoFinish: true };
    const ticked = { done: true, finishedItself: false };
    expect(afterCount(counter, ticked)).toEqual(ticked);
  });

  it('reads numbers strictly', () => {
    expect(parseCount(' 17 ')).toBe(17);
    expect(parseTarget('?')).toBeNull();
    for (const typed of ['-1', '1.5', 'ten', '1e3']) expect(() => parseCount(typed)).toThrow('whole number');
    expect(() => parseTarget('0')).toThrow('1 or more');
    expect(fraction({ ...noCounter, count: 22, target: 20 })).toBe(1);
    expect(fraction({ ...noCounter, count: 22 })).toBeNull();
  });
});

it('turns places typed in build 10 into real ones, also from its backups', async () => {
  const driver = openNodeDriver(path());
  await driver.exec(`
    ${migrations.slice(0, 6).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Old', '2026', '2026');
    INSERT INTO editions (id, game_id, created_at, updated_at) VALUES ('e', 'g', '2026', '2026');
    INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
      VALUES ('p', 'g', 'e', '2026', '2026', '2026');
    INSERT INTO entries (id, game_id, playthrough_id, kind, text, original_text, place, created_at, updated_at)
      VALUES ('1', 'g', 'p', 'note', 'A', 'A', 'Mill', '2026', '2026'),
             ('2', 'g', 'p', 'note', 'B', 'B', 'mill ', '2026', '2026'),
             ('3', 'g', 'p', 'note', 'C', 'C', NULL, '2026', '2026');
    PRAGMA user_version = 6;
  `);
  await driver.close();
  const journal = await open();
  const placesOf = async () => (await journal.entries.list('g')).map(({ id, place }) => [id, place]);
  const expected = [
    ['1', 'Mill'],
    ['2', 'Mill'],
    ['3', null],
  ];
  expect(await placesOf()).toEqual(expected);

  const backup = JSON.parse(await journal.backup.create());
  const old = {
    ...backup,
    formatVersion: 1,
    schema: 6,
    counts: { ...backup.counts, places: 0 },
    tables: {
      ...backup.tables,
      places: [],
      entries: backup.tables.entries.map(
        ({
          id,
          game_id,
          playthrough_id,
          kind,
          text,
          original_text,
          place,
          created_at,
          updated_at,
        }: Record<string, string>) => ({
          id,
          game_id,
          playthrough_id,
          kind,
          text,
          original_text,
          place,
          created_at,
          updated_at,
        }),
      ),
    },
  };
  await journal.backup.restore(JSON.stringify(old));
  expect(await placesOf()).toEqual(expected);
  await journal.close();
});
