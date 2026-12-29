/** Cases A to F of section 7 in docs/BRIEF.md, each from start to finish. The rest needs a real iPhone. */
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { noCounter } from '@/domain/journal/counter';
import { describeDay } from '@/domain/basics/dates';
import type { DiscoveryType } from '@/domain/journal/entry-kinds';
import { filterGames } from '@/domain/games/library';
import { blankPerson } from '@/domain/world/person';
import { photoCode } from '@/domain/pictures/picture';
import { buildRecap } from '@/domain/sessions/recap';
import { search } from '@/domain/journal/search';
import type { SessionDetails } from '@/domain/sessions/session';
import { parseBackup } from '@/storage/backup';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: false }),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

/** Airplane mode: every case has to pass without asking the network for anything. */
const network = jest.fn(() => Promise.reject(new TypeError('Network request failed')));
const realFetch = global.fetch;
beforeEach(() => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  network.mockClear();
  global.fetch = network as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
  expect(network).not.toHaveBeenCalled();
});

let opened = 0;
const open = () => openJournal(openNodeDriver(path()), fakeTools(`run${++opened}`));
/** Closes the app and starts it again. */
const restart = async (journal: Journal) => {
  await journal.close();
  return open();
};
const blankSession: SessionDetails = {
  place: null,
  doing: null,
  nextStep: null,
  accomplished: null,
  notes: null,
  playedAt: '2026-01-01T20:00:00.000Z',
  minutes: null,
};
const finds = async (journal: Journal, words: string) =>
  search(await journal.search.records(), words).map(({ id }) => id);

it('A: sorts a new collection without mixing up its lists', async () => {
  let journal = await open();
  const { games, collections } = journal;
  const owned = await games.add({ title: 'Tidewatch', ownership: 'owned' });
  const borrowed = await games.add({ title: 'Glass Orchard', ownership: 'borrowed' });
  const wanted = await games.add({ title: 'Red Relay' });
  await games.setStatus(borrowed.id, { playState: 'beaten', wantsToBuy: true });
  await games.setStatus(wanted.id, { wantsToBuy: true });
  const cozy = await collections.save(null, { name: 'Cozy', gameIds: [owned.id, borrowed.id] });
  await collections.save(cozy, { name: 'Calm', gameIds: [owned.id, borrowed.id] });
  await games.setStatus(owned.id, { archived: true });

  journal = await restart(journal);
  const all = await journal.games.list();
  const ids = (filter: Parameters<typeof filterGames>[1]) =>
    filterGames(all, filter)
      .map(({ id }) => id)
      .sort();
  expect(new Set(all.map(({ id }) => id)).size).toBe(3);
  expect(ids('beaten')).toEqual([borrowed.id]);
  expect(ids('wantToBuy')).toEqual([borrowed.id, wanted.id].sort());
  expect(ids('archived')).toEqual([owned.id]);
  expect(ids('all')).toEqual([borrowed.id, wanted.id].sort());
  expect(ids(`in:${cozy}`)).toEqual([borrowed.id]);
  expect(await journal.collections.list()).toMatchObject([{ name: 'Calm' }]);
  await journal.close();
});

it('B: counts Spider Faces past the reminder and back', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: elsewhere } = await journal.games.add({ title: 'Tidewatch' });
  const placeId = await journal.places.add(gameId, { name: 'Kakariko Village', parentId: null, notes: null });
  const group = { ...blankPerson, kind: 'group' as const, name: 'Spider Faces', placeId };
  const groupId = await journal.people.add(gameId, group);
  const before = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Kill gold spiders',
    placeId,
    personIds: [groupId],
    counter: { ...noCounter, count: 17, step: 1 },
    reminders: [{ id: null, at: 20, text: 'Return at 20' }],
  });
  await journal.people.edit(gameId, groupId, { ...group, aliases: ['The Weavers'] });
  await journal.games.setPhoto(gameId, 'cover', { data: 'QUJD', width: 4, height: 3 });
  const { cover } = (await journal.games.find(gameId))!;
  await journal.people.setPortrait(groupId, cover);
  expect(await finds(journal, 'spider faces')).toContain(groupId);
  expect(await finds(journal, 'weavers')).toContain(groupId);

  const after = await journal.entries.edit(before.id, {
    ...before,
    counter: { ...before.counter, count: 21, target: 100 },
  });
  journal = await restart(journal);
  const list = await journal.entries.list(gameId);
  const added = list.filter(({ text }) => text === 'Return at 20');
  expect(added).toHaveLength(1);
  // The home page, the group's page and the recap all read this one record.
  const goals = list.filter(({ personIds, text }) => personIds.includes(groupId) && text === before.text);
  expect(goals).toMatchObject([{ counter: { count: 21, target: 100 }, doneAt: null }]);
  expect((await journal.people.list(gameId))[0].portrait).toBe(cover);

  await journal.entries.setDone(added[0].id, true);
  expect(await journal.entries.find(before.id)).toMatchObject({ counter: after.counter, doneAt: null });
  await journal.entries.putBack(before.id, before);
  journal = await restart(journal);
  expect((await journal.entries.list(gameId)).map(({ text }) => text)).toEqual(['Kill gold spiders']);
  expect(await journal.entries.find(before.id)).toMatchObject({ counter: before.counter });
  expect(await journal.entries.list(elsewhere)).toEqual([]);
  await journal.close();
});

it('C: finds the way back after 47 days', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const add = (
    kind: 'discovery' | 'note' | 'todo',
    text: string,
    discoveryType: DiscoveryType | null = null,
  ) => journal.entries.add({ gameId, kind, text, discoveryType, place: 'Mill' });
  const door = await add('discovery', 'Locked door', 'lockedDoor');
  const key = await add('discovery', 'Crescent key', 'keyItem');
  await add('note', 'I think the key is for the mill');
  await add('todo', 'Ask the miller');
  const stop = (id: string, playedAt: string, nextStep: string) =>
    journal.sessions.add({ ...blankSession, id, gameId, place: 'Mill', nextStep, playedAt });
  await stop('old', '2026-01-01T12:00:00.000Z', 'Look for a key');
  await stop('new', '2026-02-17T12:00:00.000Z', 'Try the key on the door');
  await journal.entries.setDone(key.id, true);

  journal = await restart(journal);
  const sessions = await journal.sessions.list(gameId);
  const { session, sections } = buildRecap(sessions, await journal.entries.list(gameId));
  const lines = (id: string) => sections.find((section) => section.id === id)?.lines.map(({ text }) => text);
  expect(session?.id).toBe('new');
  expect(describeDay(sessions[1].playedAt, new Date(session!.playedAt))).toBe('7 weeks ago');
  expect(lines('next')).toEqual(['Try the key on the door']);
  expect(lines('here')).toEqual(['Locked door']);
  expect(lines('todos')).toEqual(['Ask the miller']);
  expect(sessions.map(({ nextStep }) => nextStep)).toEqual(['Try the key on the door', 'Look for a key']);
  expect((await journal.entries.find(door.id))?.doneAt).toBeNull();
  await journal.close();
});

it('D: keeps story, overall, stars and Beaten apart', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(gameId, {
    story: 100,
    overall: 47.3,
    rating: { score: 90, as: 'stars' },
    playState: 'beaten',
  });
  const personIds = [
    await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' }),
    await journal.people.add(gameId, { ...blankPerson, name: 'Ferryman' }),
  ];
  const goal = await journal.entries.add({ gameId, kind: 'todo', text: 'Bring oil', personIds });
  await journal.entries.edit(goal.id, { ...goal, text: 'Bring lamp oil' });

  journal = await restart(journal);
  const all = await journal.games.list();
  expect(all).toMatchObject([
    { story: 100, overall: 47.3, rating: { score: 90, as: 'stars' }, playState: 'beaten' },
  ]);
  expect(filterGames(all, 'complete')).toEqual([]);
  const [linked, ...others] = await journal.entries.list(gameId);
  expect(others).toEqual([]);
  expect(linked.text).toBe('Bring lamp oil');
  expect(linked.personIds.sort()).toEqual(personIds.sort());
  await journal.close();
});

it('E: brings everything back from a file, and refuses a broken one', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow', platform: 'SNES' });
  await journal.games.saveCopy(gameId, null, { platform: 'PC', format: 'digital' });
  const note = await journal.entries.add({ gameId, kind: 'note', text: 'Dusty', place: 'Mill > Attic' });
  const personId = await journal.people.add(gameId, {
    ...blankPerson,
    name: 'Lamp Man',
    aliases: ['Old Wick'],
  });
  const owner = { personId, placeId: null, entryId: null };
  const link = { kind: 'guide' as const, label: 'Ending', language: null, start: null };
  const url = 'https://example.com/the-secret-ending';
  const linkId = await journal.links.add(gameId, { ...link, url }, owner, false);
  await journal.hidden.set(gameId, 'link', linkId, { parts: ['url'], label: null });
  await journal.photos.add(gameId, owner, { data: 'QUJDREVG', width: 4, height: 3 });
  const [{ pictureId }] = await journal.photos.list(gameId);
  await journal.people.setPortrait(personId, photoCode(pictureId, { x: 0.2, y: 0.8, zoom: 2 }));
  // Its game is gone, so nothing can open it any more.
  await journal.drafts.set('write,nobody', { text: 'Half a thou' });

  const everything = async (from: Journal) => ({
    games: await from.games.list(),
    copies: await from.games.listCopies(gameId),
    entries: await from.entries.list(gameId),
    places: await from.places.list(gameId),
    people: await from.people.list(gameId),
    links: await from.links.list(gameId),
    link: await from.links.reveal(linkId),
    photos: await from.photos.list(gameId),
    picture: await from.games.findPhoto(pictureId),
  });
  const saved = await everything(journal);
  expect(saved.copies).toHaveLength(2);
  expect(saved.link?.url).toBe(url);
  expect(JSON.stringify(saved.links)).not.toContain('secret');

  const file = await journal.backup.create();
  expect(file).not.toContain('Half a thou');
  const clean = await openJournal(openNodeDriver(otherPath()), fakeTools('clean'));
  await clean.backup.restore(file);
  expect(await everything(clean)).toEqual(saved);
  expect(parseBackup(await clean.backup.create()).tables).toEqual(parseBackup(file).tables);

  for (const broken of [file.slice(0, -9), file.replace('QUJDREVG', 'QUJDREVH'), 'not a backup']) {
    await expect(journal.backup.restore(broken)).rejects.toThrow();
  }
  expect(await everything(journal)).toEqual(saved);
  expect(await journal.drafts.get('write,nobody')).toEqual({ text: 'Half a thou' });
  expect((await journal.entries.find(note.id))?.place).toBe('Mill › Attic');
  await journal.close();
  await clean.close();
});

it('F: hides a part, says no to the camera, and still types and saves', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Ferryman' });
  const goal = await journal.entries.add({ gameId, kind: 'todo', text: 'Pay him', personIds: [personId] });
  await journal.games.setSections(gameId, '-status,-photos');
  await journal.entries.edit(goal.id, { ...goal, text: 'Pay him two coins' });
  await journal.close();

  const press = async (name: string | RegExp) =>
    fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
  const picture = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/picture?use=cover` });
  await press('Camera for the cover');
  expect(await screen.findByText(/The camera is off for this app/)).toBeTruthy();
  await act(async () => picture.unmount());

  await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  expect(await screen.findByText('Pay him two coins')).toBeTruthy();
  await press('+ Note');
  fireEvent.changeText(await screen.findByLabelText('Note text'), 'He only takes silver');
  await press('Save');
  await waitFor(() => expect(screen.getAllByText('He only takes silver').length).toBeGreaterThan(0));
  await screen.unmount();

  journal = await open();
  await journal.games.setSections(gameId, null);
  expect(await journal.entries.find(goal.id)).toMatchObject({
    text: 'Pay him two coins',
    originalText: 'Pay him',
    personIds: [personId],
  });
  expect(await journal.entries.list(gameId)).toHaveLength(2);
  await journal.close();
});
