import { photosAbout, wholeGame } from '@/domain/photo';
import { photoCode, photoIdOf } from '@/domain/picture';
import { blankPerson } from '@/domain/person';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const picture = { data: 'QUJD', width: 4, height: 3 };

it('keeps photos with what they are about', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' });
  const about = { ...wholeGame, personId };
  const id = await journal.photos.add(gameId, about, picture);
  await journal.photos.add(gameId, wholeGame, picture);
  await journal.photos.describe(id, '  By the well ');
  const all = await journal.photos.list(gameId);
  expect(photosAbout(all, about).map(({ description }) => description)).toEqual(['By the well']);
  expect(photosAbout(all, wholeGame)).toHaveLength(1);
  expect(await journal.photos.room()).toEqual({ count: 2, bytes: 8 });
});

it('keeps the picture of a deleted photo while a portrait is cut from it', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const group = await journal.people.add(gameId, { ...blankPerson, kind: 'group', name: 'Night Watch' });
  const owner = { ...wholeGame, personId: group };
  const used = await journal.photos.add(gameId, owner, picture);
  const loose = await journal.photos.add(gameId, owner, picture);
  const ids = (await journal.photos.list(gameId)).map(({ id, pictureId }) => [id, pictureId]);
  const pictureOf = (id: string) => ids.find(([photo]) => photo === id)![1];
  const portrait = photoCode(pictureOf(used), { x: 0.2, y: 0.8, zoom: 2 });
  await journal.people.setPortrait(group, portrait);
  await journal.photos.remove(used);
  await journal.photos.remove(loose);
  await journal.photos.restore(loose);
  await journal.photos.remove(loose);
  await journal.close();

  // Starting the app is what cleans up.
  journal = await open('later');
  const [{ portrait: kept }] = await journal.people.list(gameId);
  expect(kept).toBe(portrait);
  expect(await journal.games.findPhoto(photoIdOf(kept)!)).toEqual(picture);
  // It stays until the player deletes it for good, so it can still come back.
  expect(await journal.games.findPhoto(pictureOf(loose))).toEqual(picture);
  await journal.trash.erase('photo', loose);
  await journal.trash.erase('photo', used);
  expect(await journal.games.findPhoto(pictureOf(loose))).toBeNull();
  expect(await journal.games.findPhoto(pictureOf(used))).toEqual(picture);
  expect(await journal.photos.list(gameId)).toEqual([]);

  // Editing someone leaves the portrait alone.
  await journal.people.edit(gameId, group, { ...blankPerson, kind: 'group', name: 'The Watch' });
  expect((await journal.people.list(gameId))[0].portrait).toBe(portrait);
});

it('puts photos and portraits in the backup', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const { id: entryId } = await journal.entries.add({ gameId, kind: 'note', text: 'Symbol' });
  await journal.photos.add(gameId, { ...wholeGame, entryId }, picture);
  const before = await journal.photos.list(gameId);
  const file = await journal.backup.create();
  await journal.photos.remove(before[0].id);
  await journal.backup.restore(file);
  expect(await journal.photos.list(gameId)).toEqual(before);
  expect(await journal.games.findPhoto(before[0].pictureId)).toEqual(picture);
});
