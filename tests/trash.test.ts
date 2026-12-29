import { readFileSync } from 'node:fs';

import { blankPerson } from '@/domain/world/person';
import type { Journal } from '@/storage/journal';
import { openJournal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());
const picture = { data: 'QUJD', width: 4, height: 3 };
const details = {
  kind: 'guide',
  url: 'https://example.com/a',
  label: 'Guide',
  language: null,
  start: null,
} as const;

const rows = async (journal: Journal) =>
  (JSON.parse(await journal.backup.create()) as { counts: Record<string, number> }).counts;

it('lists everything deleted and brings a photo back with who it is about', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' });
  const owner = { personId, placeId: null, entryId: null };
  const photo = await journal.photos.add(gameId, owner, picture);
  const link = await journal.links.add(gameId, details, owner, false);
  await journal.photos.remove(photo);
  await journal.links.remove(link);
  await journal.people.remove(personId);
  expect((await journal.trash.list()).map(({ kind, title }) => [kind, title])).toEqual([
    ['person', 'Lamp Man'],
    ['link', 'Guide'],
    ['photo', 'Photo'],
  ]);
  await journal.trash.restore('photo', photo);
  expect((await journal.people.list(gameId)).map(({ name }) => name)).toEqual(['Lamp Man']);
  expect(await journal.photos.list(gameId)).toHaveLength(1);
  await journal.trash.restore('link', link);
  expect(await journal.links.list(gameId)).toMatchObject([{ personId }]);
  expect(await journal.trash.list()).toEqual([]);
});

it('brings back a deleted place with the links to what was written there', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const { id } = await journal.entries.add({ gameId, kind: 'note', text: 'Door', place: 'Castle > Hall' });
  const [castle, hall] = await journal.places.list(gameId);
  await journal.places.remove(castle.id);
  await journal.places.remove(hall.id);
  expect((await journal.entries.find(id))!.place).toBeNull();
  await journal.trash.restore('place', castle.id);
  await journal.trash.restore('place', hall.id);
  expect((await journal.entries.find(id))!.place).toBe('Castle › Hall');
});

it('erases one thing for good and leaves what was about it', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const entry = await journal.entries.add({ gameId, kind: 'note', text: 'Door', place: 'Zanzibar > Hall' });
  const [outer, hall] = await journal.places.list(gameId);
  await journal.photos.add(gameId, { personId: null, placeId: outer.id, entryId: null }, picture);
  await journal.drafts.set(`place/${gameId}/${outer.id}`, { name: 'Zanzibar 2' });

  await expect(journal.trash.erase('place', outer.id)).rejects.toThrow('stays');
  await journal.places.remove(outer.id);
  await journal.trash.erase('place', outer.id);
  expect(await journal.places.list(gameId)).toMatchObject([{ id: hall.id, parentId: null }]);
  expect((await journal.entries.find(entry.id))!.place).toBe('Hall');
  expect(await rows(journal)).toMatchObject({ places: 1, photos: 0, pictures: 0 });

  // The words themselves are gone from the file, apart from the note that says how it was typed.
  await journal.entries.remove(entry.id);
  await journal.trash.erase('entry', entry.id);
  await journal.close();
  expect(readFileSync(path(), 'latin1')).not.toContain('Zanzibar');
});

it('erases a checklist with its steps, and a to-do keeps going without its discovery', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const found = await journal.entries.add({ gameId, kind: 'discovery', text: 'Door' });
  const list = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Open it',
    sourceId: found.id,
    steps: [{ id: null, text: 'Key', optional: false }],
  });
  await journal.entries.remove(found.id);
  await journal.trash.erase('entry', found.id);
  expect((await journal.entries.find(list.id))!.sourceId).toBeNull();
  await journal.entries.remove(list.id);
  expect(await journal.trash.list()).toHaveLength(1);
  await journal.trash.erase('entry', list.id);
  expect((await rows(journal)).entries).toBe(0);
});

it('keeps the hours right when a deleted stopping point is erased', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.playTime.start(gameId);
  const id = journal.sessions.newId();
  await journal.sessions.add({
    id,
    gameId,
    place: 'Pier',
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    playedAt: '2026-01-01T12:30:00.000Z',
    minutes: 45,
    ends: true,
  });
  await journal.sessions.remove(id);
  const without = (await journal.games.find(gameId))!.playMinutes;
  await journal.trash.erase('session', id);
  expect((await journal.games.find(gameId))!.playMinutes).toBe(without);
});

it('moves a playthrough to another copy, and keeps the only one', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch', platform: 'Switch' });
  await journal.entries.add({ gameId, kind: 'note', text: 'Mine' });
  const [first] = await journal.games.listCopies(gameId);
  await journal.games.removeCopy(first.id);
  await expect(journal.trash.erase('copy', first.id)).rejects.toThrow('only copy');
  await journal.games.saveCopy(gameId, null, { platform: 'PC' });
  await journal.trash.erase('copy', first.id);
  expect(await journal.entries.list(gameId)).toHaveLength(1);
});

it('erases a whole game and nothing of the others', async () => {
  const journal = await open();
  const other = await journal.games.add({ title: 'Other' });
  await journal.entries.add({ gameId: other.id, kind: 'note', text: 'Mine', place: 'Pier' });
  const before = await rows(journal);
  const id = await addSampleGame(journal);
  const [entry] = await journal.entries.list(id);
  await journal.hidden.set(id, 'entry', entry.id, { parts: ['text'], label: null });
  const collection = await journal.collections.save(null, { name: 'Spooky', gameIds: [id] });
  await journal.collections.remove(collection);
  await journal.photos.add(id, { personId: null, placeId: null, entryId: entry.id }, picture);
  await journal.games.setPhoto(id, 'cover', picture);
  await journal.games.remove(id);
  await journal.trash.eraseAll();
  expect(await journal.trash.list()).toEqual([]);
  expect({ ...(await rows(journal)), settings: 0 }).toEqual({ ...before, settings: 0 });
});

it('keeps the way back to a deleted place and tab when what was there is edited in between', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const placeId = await journal.places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  const tabId = await journal.ownTabs.save(gameId, null, { name: 'Bells', emoji: '🔔' });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man', placeId });
  const { id } = await journal.entries.add({ gameId, kind: 'note', text: 'Rings twice', placeId, tabId });
  await journal.places.remove(placeId);
  await journal.ownTabs.remove(tabId);

  const [entry] = await journal.entries.list(gameId);
  expect(entry).toMatchObject({ placeId: null, tabId: null });
  await journal.entries.edit(id, { ...entry, text: 'Rings three times' });
  const [person] = await journal.people.list(gameId);
  await journal.people.edit(gameId, personId, { ...person, name: 'Lamplighter' });

  await journal.trash.restore('place', placeId);
  await journal.trash.restore('tab', tabId);
  const [after] = await journal.entries.list(gameId);
  expect(after).toMatchObject({ text: 'Rings three times', placeId, tabId });
  expect(await journal.people.list(gameId)).toMatchObject([{ name: 'Lamplighter', placeId }]);
  // With the place in sight again, taking it off is a choice.
  await journal.entries.edit(id, { ...after, placeId: null, place: null });
  expect((await journal.entries.list(gameId))[0].placeId).toBeNull();
  await journal.close();
});

it('keeps the words of a step that was taken off a checklist hidden', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const list = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Before the end',
    steps: [{ id: null, text: 'Betray the keeper', optional: false }],
  });
  await journal.entries.edit(list.id, { ...list, steps: [] });
  expect((await journal.trash.list()).map(({ title }) => title)).toEqual(['Betray the keeper']);
  await journal.hidden.set(gameId, 'entry', list.id, { parts: ['steps'], label: 'Later' });
  const [step] = await journal.trash.list();
  // Not even the harmless name of the checklist, which could be taken for the checklist itself.
  expect(step.title).toBe('Hidden to-do');
  await journal.hidden.setShown('entry', list.id, true);
  expect((await journal.trash.list())[0].title).toBe('Betray the keeper');
});
