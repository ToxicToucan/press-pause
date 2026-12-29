import { blankPerson } from '@/domain/world/person';
import { search } from '@/domain/journal/search';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

async function start() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Café Mystère', officialTitle: 'かがみの森' });
  const find = async (typed: string) =>
    search(await journal.search.records(), typed).map(({ kind, title }) => `${kind}: ${title}`);
  return { journal, gameId, find };
}

it('finds games, notes, people and places whatever the accents, case or width', async () => {
  const { journal, gameId, find } = await start();
  await journal.people.add(gameId, {
    ...blankPerson,
    name: 'Lamp Man',
    officialName: 'Ōtsuki',
    aliases: ['The Glow'],
  });
  await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Locked chest',
    details: 'Needs a crescent key',
    place: 'Castle > East Hall',
  });
  expect(await find('cafe mystere')).toEqual(['game: Café Mystère']);
  expect(await find('かがみ')).toEqual(['game: Café Mystère']);
  expect(await find('GLOW')).toEqual(['person: Lamp Man']);
  expect(await find('otsuki')).toEqual(['person: Lamp Man']);
  expect(await find('crescent chest')).toEqual(['entry: Locked chest']);
  expect((await find('east hall')).sort()).toEqual(['entry: Locked chest', 'place: Castle › East Hall']);
  expect(await find('  ')).toEqual([]);
  expect(await find('dragon')).toEqual([]);
});

it('says why something matched when its title does not', async () => {
  const { journal, gameId } = await start();
  const details = `${'Long story. '.repeat(20)}The lever is under the crescent rug. ${'More. '.repeat(20)}`;
  await journal.entries.add({ gameId, kind: 'note', text: 'Tower', details });
  const [hit] = search(await journal.search.records(), 'crescent');
  expect(hit.because).toContain('under the crescent rug');
  expect(Array.from(hit.because!).length).toBeLessThan(100);
});

it('leaves out what was deleted and what belongs to an earlier playthrough', async () => {
  const { journal, gameId, find } = await start();
  const note = await journal.entries.add({ gameId, kind: 'note', text: 'Secret stair' });
  await journal.entries.remove(note.id);
  expect(await find('stair')).toEqual([]);
  await journal.entries.restore(note.id);
  expect(await find('stair')).toHaveLength(1);
  await journal.close();

  const driver = openNodeDriver(path());
  await driver.exec('UPDATE playthroughs SET is_current = 0');
  await driver.close();
  const again = await openJournal(openNodeDriver(path()), fakeTools('again'));
  expect(search(await again.search.records(), 'stair')).toEqual([]);
});

it('moves a thought into a game once, word for word, and back with undo', async () => {
  const { journal, gameId, find } = await start();
  const { inbox, entries } = journal;
  const id = await inbox.add('  The bell rings   twice at night ');
  expect(await find('bell')).toEqual(['thought: The bell rings   twice at night']);
  await expect(inbox.add('  ')).rejects.toThrow('Write something');

  const entryId = await inbox.move(id, gameId, { kind: 'discovery', discoveryType: null, tabId: null });
  expect(await inbox.list()).toEqual([]);
  expect(await entries.find(entryId)).toMatchObject({
    kind: 'discovery',
    originalText: 'The bell rings   twice at night',
  });
  expect(await find('bell')).toEqual(['entry: The bell rings   twice at night']);
  await expect(inbox.move(id, gameId, { kind: 'note', discoveryType: null, tabId: null })).rejects.toThrow(
    'no longer',
  );
  expect(await entries.list(gameId)).toHaveLength(1);

  await inbox.undoMove(id, entryId);
  expect(await inbox.list()).toHaveLength(1);
  expect(await entries.list(gameId)).toEqual([]);
  await inbox.remove(id);
  expect(await inbox.list()).toEqual([]);
  await inbox.restore(id);
  expect(await inbox.list()).toHaveLength(1);
});
