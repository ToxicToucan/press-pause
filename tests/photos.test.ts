import { photosAbout, wholeGame } from '@/domain/pictures/photo';
import { photoCode, photoIdOf } from '@/domain/pictures/picture';
import { blankPerson } from '@/domain/world/person';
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

it('lists what takes up room, clears out what is picked, and keeps hidden ones to itself', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const person = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' });
  await journal.games.setPhoto(gameId, 'cover', { ...picture, data: 'A'.repeat(500) });
  const big = await journal.photos.add(gameId, wholeGame, { ...picture, data: 'B'.repeat(400) });
  await journal.photos.describe(big, 'The mill');
  const other = await journal.photos.add(gameId, { ...wholeGame, personId: person }, picture);
  const face = await journal.photos.add(gameId, { ...wholeGame, personId: person }, picture);
  const faceId = (await journal.photos.list(gameId)).find(({ id }) => id === face)!.pictureId;
  await journal.people.setPortrait(person, photoCode(faceId));
  const seen = async () =>
    (await journal.photos.stored()).pictures.map(({ title, about, photoId }) => [title, about, photoId]);
  const list = await seen();
  expect(list.slice(0, 2)).toEqual([
    ['Cover', 'Tidewatch', null],
    ['The mill', 'Photo · Tidewatch', big],
  ]);
  // The face is a photo too, but a portrait needs it.
  expect(list.slice(2)).toEqual(
    expect.arrayContaining([
      ['Photo', 'Tidewatch', other],
      ['Lamp Man', 'Portrait · Tidewatch', null],
    ]),
  );

  await journal.hidden.set(gameId, 'person', person, { parts: ['name', 'portrait'], label: null });
  await journal.hidden.set(gameId, 'photo', big, { parts: ['picture', 'description'], label: null });
  const { pictures } = await journal.photos.stored();
  expect(JSON.stringify(pictures)).not.toMatch(/Lamp Man|The mill/);
  expect(pictures.filter(({ isHidden }) => isHidden)).toHaveLength(2);

  await journal.photos.removeAll([big, other]);
  expect(await journal.photos.stored()).toMatchObject({ deletedBytes: 404 });
  await journal.photos.restoreAll([big]);
  expect(await journal.photos.stored()).toMatchObject({ deletedBytes: 4 });
  await journal.trash.eraseAll();
  expect(await journal.photos.stored()).toMatchObject({ deletedBytes: 0 });
});

it('keeps a smaller copy for lists, out of the backup', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.photos.add(gameId, wholeGame, picture);
  const [{ pictureId }] = await journal.photos.list(gameId);
  expect(await journal.photos.findSmall(pictureId)).toEqual({ ...picture, isSmall: false });
  await journal.photos.saveSmall(pictureId, 'c21hbGw=');
  expect(await journal.photos.findSmall(pictureId)).toEqual({ ...picture, data: 'c21hbGw=', isSmall: true });
  expect(await journal.games.findPhoto(pictureId)).toEqual(picture);
  const file = await journal.backup.create();
  expect(file).not.toContain('c21hbGw=');
  await journal.backup.restore(file);
  expect(await journal.photos.findSmall(pictureId)).toEqual({ ...picture, isSmall: false });
});

it('knows what each picture is used for, and only drops what nothing uses', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'No picture' });
  for (const use of ['cover', 'banner', 'spine'] as const) await journal.games.setPhoto(gameId, use, picture);
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' });
  await journal.photos.add(gameId, { ...wholeGame, personId }, picture);
  await journal.photos.add(gameId, wholeGame, picture);
  const [{ pictureId }] = await journal.photos.list(gameId);
  await journal.people.setPortrait(personId, photoCode(pictureId));
  await journal.maps.add(gameId, 'Harbor', picture);
  const uses = async () => (await journal.photos.stored()).pictures.map(({ use }) => use).sort();
  const all = ['banner', 'cover', 'map', 'photo', 'portrait', 'spine'];
  expect(await uses()).toEqual(all);
  await journal.close();
  journal = await open('b');
  expect(await uses()).toEqual(all);
  // The cover goes, and the next start drops its picture alone.
  await journal.games.setPictures(gameId, { cover: null });
  expect((await journal.photos.room()).count).toBe(6);
  await journal.close();
  journal = await open('c');
  expect((await journal.photos.room()).count).toBe(5);
  await journal.close();
});
