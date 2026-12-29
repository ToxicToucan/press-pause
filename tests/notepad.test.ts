import { parseEntryText } from '@/domain/journal/entry';
import {
  findTarget,
  foldersOf,
  linkedFrom,
  suggest,
  targetsOf,
  toPageRef,
  type Records,
} from '@/domain/writing/notepad';
import { blankPerson } from '@/domain/world/person';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
let journal: Journal;
let gameId: string;
beforeEach(async () => {
  journal = await openJournal(openNodeDriver(path()), fakeTools());
  gameId = (await journal.games.add({ title: 'Tidewatch' })).id;
});
afterEach(() => journal.close());

const note = (text: string) => journal.entries.add({ gameId, kind: 'note', text });
const person = (name: string, more: Partial<typeof blankPerson> = {}) =>
  journal.people.add(gameId, { ...blankPerson, name, ...more });
const records = async (): Promise<Records> => ({
  entries: await journal.entries.list(gameId),
  people: await journal.people.list(gameId),
  places: await journal.places.list(gameId),
  maps: await journal.maps.list(gameId),
});
const textOf = async (id: string) => (await journal.entries.find(id))?.text;

it('puts every note in one folder, and keeps a tab that is off while something is in it', async () => {
  const recipes = await journal.ownTabs.save(gameId, null, { name: 'Recipes', emoji: '🥣' });
  await note('# The *bell*\nRings twice');
  await journal.entries.add({ gameId, kind: 'todo', text: 'Light the lamp' });
  await journal.entries.add({ gameId, kind: 'note', text: 'Soup', tabId: recipes });
  await journal.entries.add({ gameId, kind: 'discovery', discoveryType: 'code', text: '*417*' });
  await person('Mara');
  const folders = foldersOf(
    gameId,
    await records(),
    ['journal', 'person', 'notes', 'code', 'puzzle', recipes],
    ['journal', 'notes', recipes],
    await journal.ownTabs.list(gameId),
  );
  expect(folders.map(({ label, pages }) => [label, pages.map(({ title }) => title)])).toEqual([
    ['Characters', ['Mara']],
    ['Notes', ['Game notes', 'The bell']],
    ['To-dos', ['Light the lamp']],
    ['Codes', ['417']],
    ['Recipes', ['Soup']],
  ]);
});

it('finds what a link means by any of its names, and never something with a hidden name', async () => {
  await person('Mara', { aliases: ['The keeper'] });
  const king = await person('The king');
  await journal.hidden.set(gameId, 'person', king, { parts: ['name'], label: null });
  await note('The keeper');
  await journal.entries.add({ gameId, kind: 'note', text: 'Door', place: 'Castle > East Hall' });
  const targets = targetsOf(await records());
  expect(findTarget(targets, 'the  KEEPER')?.kind).toBe('entry');
  expect(findTarget(targets, 'castle > east hall')?.name).toBe('East Hall');
  expect(findTarget(targets, 'The king')).toBeNull();
  expect(suggest(targets, 'keep').map(({ name }) => name)).toEqual(['Mara', 'The keeper']);
  expect(toPageRef('entry/a')).toEqual({ kind: 'entry', id: 'a' });
  expect(toPageRef('recipe/a')).toBeNull();
});

it('lists the pages that link here', async () => {
  const { id } = await note('The bell');
  await note('See [[the bell]] at noon');
  await note('The bell without a link');
  const from = linkedFrom({ kind: 'entry', id }, await records(), 'Ask about [[The bell]]');
  expect(from.map(({ name }) => name)).toEqual(['Game notes', 'See the bell at noon']);
});

it('makes a note once its draft is done, and one without a game waits in Quick add', async () => {
  await journal.drafts.set('new', 'The b');
  const page = await journal.pages.create({
    gameId,
    text: 'The bell',
    draft: 'new',
    kind: 'note',
    discoveryType: null,
    tabId: null,
  });
  expect(page.kind).toBe('entry');
  expect(await textOf(page.id)).toBe('The bell');
  expect(await journal.drafts.get('new')).toBeNull();
  const loose = await journal.pages.create({
    gameId: null,
    text: 'Loose',
    draft: 'x',
    kind: 'note',
    discoveryType: null,
    tabId: null,
  });
  expect(loose.kind).toBe('thought');
  expect((await journal.inbox.list()).map(({ text }) => text)).toEqual(['Loose']);
});

it('saves each letter without telling, keeps the last words of an emptied note, and links follow its name', async () => {
  const { id } = await note('The bell\nRings twice');
  const other = await note('See [[The bell]] and [[the bell|it]]');
  const heard = jest.fn();
  const stop = journal.onChange(heard);
  await journal.pages.write({ kind: 'entry', id }, 'The gong\nRings twice');
  await journal.pages.write({ kind: 'entry', id }, '  ');
  expect(heard).not.toHaveBeenCalled();
  expect(await textOf(id)).toBe('The gong\nRings twice');
  expect(await textOf(other.id)).toBe('See [[The bell]] and [[the bell|it]]');

  await journal.pages.settle({ kind: 'entry', id }, 'The bell');
  expect(heard).toHaveBeenCalledTimes(1);
  stop();
  expect(await textOf(other.id)).toBe('See [[The gong]] and [[The gong|it]]');

  // Notes on a character can be emptied, and too much text is refused as everywhere.
  const mara = await person('Mara', { notes: 'Knows' });
  await journal.pages.write({ kind: 'person', id: mara }, '');
  expect((await journal.people.list(gameId))[0].notes).toBeNull();
  const long = 'a'.repeat(1_000_000);
  expect(() => parseEntryText(long)).toThrow();
  await expect(journal.pages.write({ kind: 'entry', id }, long)).rejects.toThrow();
});

it('counts the pages of a game, without the steps of a list', async () => {
  await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Lamps',
    steps: [{ id: null, text: 'Mill', optional: false }],
  });
  await journal.games.setNotes(gameId, 'Free words');
  await person('Mara');
  expect(await journal.pages.count()).toEqual({ [gameId]: 3 });
});
