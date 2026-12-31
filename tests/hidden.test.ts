import { hideableParts, type HideableKind } from '@/domain/journal/hidden';
import { blankPerson } from '@/domain/world/person';
import { buildRecap } from '@/domain/sessions/recap';
import type { Journal } from '@/storage/journal';
import { openJournal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { readableCopy } from '@/storage/readable-copy';
import { createSpreadsheet } from '@/storage/spreadsheet';
import { readGlance } from '@/state/glance';
import { strFromU8, unzipSync } from 'fflate';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
/** Said in every text there is, so any leak shows. */
const secret = 'zanzibar';
const every = (kind: HideableKind) => Object.keys(hideableParts[kind]);
const counter = { count: 17, target: 20, step: 1, unit: secret, autoFinish: true };

async function fill(journal: Journal) {
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const placeId = await journal.places.add(gameId, { name: secret, parentId: null, notes: secret });
  const personId = await journal.people.add(gameId, {
    ...blankPerson,
    name: secret,
    officialName: secret,
    aliases: [secret],
    description: secret,
    affiliation: secret,
    status: secret,
    firstMet: secret,
    lastSeen: secret,
    notes: secret,
    placeId,
  });
  const todo = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: secret,
    details: secret,
    placeId,
    personIds: [personId],
    pinned: true,
    counter,
    reminders: [{ id: null, at: 18, text: secret }],
  });
  const list = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: secret,
    steps: [{ id: null, text: secret, optional: false }],
  });
  const session = await journal.sessions.add({
    id: 'session',
    gameId,
    place: secret,
    doing: secret,
    nextStep: secret,
    accomplished: secret,
    notes: secret,
    playedAt: '2026-01-01T12:00:00.000Z',
    minutes: 30,
  });
  const door = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: secret,
    needs: secret,
    clues: [{ kind: 'theory', text: secret }],
    solution: secret,
  });
  const owner = { personId, placeId: null, entryId: null };
  const link = await journal.links.add(
    gameId,
    { kind: 'wiki', url: `https://${secret}.example.com/`, label: secret, language: null, start: null },
    owner,
    true,
  );
  const photo = await journal.photos.add(gameId, owner, { data: 'QUJD', width: 4, height: 3 });
  await journal.photos.describe(photo, secret);
  const things: [HideableKind, string][] = [
    ['place', placeId],
    ['person', personId],
    ['entry', todo.id],
    ['entry', list.id],
    ['session', session.id],
    ['link', link],
    ['photo', photo],
    ['entry', door.id],
  ];
  return { gameId, things, todo, list, personId, placeId, link, photo };
}

/** Everything the screens can ask for. */
async function shown(journal: Journal, gameId: string): Promise<string> {
  const [entries, sessions] = [await journal.entries.list(gameId), await journal.sessions.list(gameId)];
  return JSON.stringify([
    entries,
    sessions,
    buildRecap(sessions, entries),
    await Promise.all(entries.map(({ id }) => journal.entries.find(id))),
    await Promise.all(sessions.map(({ id }) => journal.sessions.find(id))),
    await journal.entries.listPinned(),
    await journal.people.list(gameId),
    await journal.places.list(gameId),
    await journal.links.list(gameId),
    await journal.photos.list(gameId),
    await journal.search.records(),
    await journal.trash.list(),
    await readableCopy(journal),
    Object.values(unzipSync(await createSpreadsheet(journal))).map((bytes) => strFromU8(bytes)),
    await obsidianExport(journal, 'Journal'),
    await readGlance(journal),
  ]);
}

it('never gives a hidden word to anything that shows, searches or shares', async () => {
  let journal = await open();
  const { gameId, things } = await fill(journal);
  expect(await shown(journal, gameId)).toContain(secret);
  const pictureId = (await journal.photos.list(gameId))[0].pictureId;

  for (const [kind, id] of things) {
    await journal.hidden.set(gameId, kind, id, { parts: every(kind), label: null });
  }
  await journal.close();
  journal = await open('later');
  const text = await shown(journal, gameId);
  expect(text).not.toContain(secret);
  expect(text).not.toContain(pictureId);
  expect(text).toContain('Hidden character');
  expect(await journal.hidden.count()).toBe(things.length);

  // Deleted things don't give it away either.
  await journal.people.remove(things[1][1]);
  await journal.places.remove(things[0][1]);
  await journal.sessions.remove('session');
  for (const index of [2, 3, 7]) await journal.entries.remove(things[index][1]);
  await journal.links.remove(things[5][1]);
  await journal.photos.remove(things[6][1]);
  expect(await journal.trash.list()).toHaveLength(things.length);
  expect(await shown(journal, gameId)).not.toContain(secret);
  // The private backup does have it, or it couldn't bring it back.
  expect(await journal.backup.create()).toContain(secret);
});

it('keeps a link and steps out of the files when what they are about is hidden', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  // So the widget is about it too.
  await journal.games.setStatus(gameId, { playState: 'playing' });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Lamp Man' });
  const list = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Unmask the Lamp Man',
    steps: [{ id: null, text: 'Take his lamp', optional: false }],
  });
  const url = 'https://wiki.example.com/Lamp_Man';
  const details = { kind: 'wiki', url, label: null, language: null, start: null } as const;
  for (const owner of [
    { personId, placeId: null, entryId: null },
    { personId: null, placeId: null, entryId: list.id },
  ]) {
    await journal.links.add(gameId, details, owner, false);
  }
  const files = async () =>
    JSON.stringify([
      await readableCopy(journal),
      Object.values(unzipSync(await createSpreadsheet(journal))).map((bytes) => strFromU8(bytes)),
      (await obsidianExport(journal, 'Journal')).notes,
      (await readGlance(journal)).content.next,
    ]);
  expect(await files()).toMatch(/Lamp_Man[^]*Take his lamp/);
  await journal.hidden.set(gameId, 'person', personId, { parts: ['name'], label: null });
  await journal.hidden.set(gameId, 'entry', list.id, { parts: ['text'], label: null });
  expect(await files()).not.toMatch(/lamp/i);
  await journal.close();
});

it('hides one part without touching the rest, and calls it what the player says', async () => {
  const journal = await open();
  const { gameId, personId, placeId, todo } = await fill(journal);
  await journal.hidden.set(gameId, 'person', personId, {
    parts: ['name', 'nonsense'],
    label: ' The masked one ',
  });
  const [person] = await journal.people.list(gameId);
  expect(person).toMatchObject({
    name: 'The masked one',
    officialName: null,
    aliases: [],
    status: secret,
    hidden: ['name'],
  });
  const [records] = [await journal.search.records()];
  expect(records.find(({ id }) => id === personId)).toMatchObject({ title: 'The masked one' });

  // A place named in a path goes by its other name there too.
  await journal.hidden.set(gameId, 'place', placeId, { parts: ['name'], label: 'Somewhere' });
  expect((await journal.entries.find(todo.id))!.place).toBe('Somewhere');
  expect(await readableCopy(journal)).not.toContain('Somewhere');
});

it('looks once, unlocks for this playthrough, and hides again', async () => {
  const journal = await open();
  const { gameId, personId } = await fill(journal);
  const parts = every('person');
  await journal.hidden.set(gameId, 'person', personId, { parts, label: null });
  expect((await journal.people.reveal(gameId, personId))!.name).toBe(secret);
  expect((await journal.people.list(gameId))[0].name).toBe('Hidden character');

  await journal.hidden.setShown('person', personId, true);
  expect((await journal.people.list(gameId))[0]).toMatchObject({ name: secret, hidden: [] });
  expect(await journal.hidden.find('person', personId)).toEqual({ parts, label: null, isShown: true });
  await journal.hidden.setShown('person', personId, false);
  expect((await journal.people.list(gameId))[0].name).toBe('Hidden character');

  // A link that comes along to another playthrough is hidden there again.
  const link = await journal.links.add(
    gameId,
    { kind: 'wiki', url: `https://${secret}.example.com/`, label: null, language: null, start: null },
    { personId: null, placeId: null, entryId: null },
    true,
  );
  await journal.hidden.set(gameId, 'link', link, { parts: ['url'], label: null });
  await journal.hidden.setShown('link', link, true);
  expect((await journal.links.list(gameId))[0].url).toContain(secret);
  const { before } = await journal.playthroughs.start(gameId, {
    kind: 'replay',
    name: null,
    keepLinks: true,
  });
  expect((await journal.links.list(gameId)).map(({ url }) => url)).toEqual(['']);
  await journal.playthroughs.switchTo(before);
  expect((await journal.links.list(gameId))[0].url).toContain(secret);

  await journal.hidden.set(gameId, 'person', personId, { parts: [], label: null });
  expect(await journal.hidden.find('person', personId)).toBeNull();
});

it('counts, finishes and undoes without losing a total it kept to itself', async () => {
  const journal = await open();
  const { gameId, todo } = await fill(journal);
  await journal.hidden.set(gameId, 'entry', todo.id, { parts: ['target', 'steps'], label: null });
  const { before, after } = await journal.entries.addToCount(todo.id, 1);
  expect(after.counter).toMatchObject({ count: 18, target: null, unit: null });
  // The to-do from the reminder is there, and doesn't say what it is.
  const added = (await journal.entries.list(gameId)).find(({ sourceId }) => sourceId === todo.id)!;
  expect(added.text).toBe('Hidden to-do');
  expect((await journal.entries.reveal(added.id))!.text).toBe(secret);

  await journal.entries.putBack(todo.id, before);
  expect((await journal.entries.reveal(todo.id))!.counter).toEqual(counter);
  expect((await journal.entries.list(gameId)).some(({ id }) => id === added.id)).toBe(false);

  const shownEntry = (await journal.entries.find(todo.id))!;
  await journal.entries.setDone(todo.id, true);
  await journal.entries.putBack(todo.id, shownEntry);
  expect((await journal.entries.reveal(todo.id))!).toMatchObject({ counter, doneAt: null });
});

it('keeps a single hidden step out of its checklist', async () => {
  const journal = await open();
  const { gameId, list } = await fill(journal);
  const [step] = list.steps;
  await journal.hidden.set(gameId, 'entry', step.id, { parts: ['text'], label: 'Step two' });
  // It says so, because a form that didn't would save the other name over it.
  expect(await journal.entries.find(list.id)).toMatchObject({
    hidden: ['steps'],
    steps: [{ text: 'Step two' }],
  });
  expect((await journal.entries.reveal(list.id))!.steps[0].text).toBe(secret);
  await journal.hidden.setShown('entry', list.id, true);
  expect(await journal.entries.find(list.id)).toMatchObject({ hidden: [], steps: [{ text: secret }] });
});

it('puts what is hidden in the backup and keeps it hidden after restoring', async () => {
  const journal = await open();
  const { gameId, things } = await fill(journal);
  for (const [kind, id] of things) {
    await journal.hidden.set(gameId, kind, id, { parts: every(kind), label: null });
  }
  const file = await journal.backup.create();
  await journal.hidden.set(gameId, ...things[1], { parts: [], label: null });
  await journal.backup.restore(file);
  expect(await shown(journal, gameId)).not.toContain(secret);
});
