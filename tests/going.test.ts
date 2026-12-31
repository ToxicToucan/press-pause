import { growDrawing, growCanvas } from '@/domain/maps/canvas';
import { emptyDrawing, gridOf } from '@/domain/maps/drawing';
import { blankEntry, type Entry, type EntryDetails } from '@/domain/journal/entry';
import { fullFog } from '@/domain/maps/fog';
import { goingOf, wordsOfGoing } from '@/domain/sessions/going';
import { glanceNext } from '@/domain/app/glance';
import { sheet, sheetSize, type GameMap } from '@/domain/maps/map';
import { shutDoors } from '@/domain/maps/map-words';
import { narrate } from '@/domain/listen/narration';
import { buildRecap } from '@/domain/sessions/recap';
import type { SessionDetails } from '@/domain/sessions/session';
import { doorSpot, maySolve, noteSpot, triesFor } from '@/domain/journal/try-here';
import { openJournal, type Journal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());

const blank: SessionDetails = {
  place: null,
  doing: null,
  nextStep: null,
  accomplished: null,
  notes: null,
  playedAt: '2026-01-01T12:00:00.000Z',
  minutes: null,
};

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const add = (kind: 'note' | 'todo' | 'discovery', text: string, more: Partial<EntryDetails> = {}) =>
    journal.entries.add({ ...blankEntry, ...more, kind, text, gameId });
  const stop = (details: Partial<SessionDetails>) =>
    journal.sessions.add({ ...blank, ...details, gameId, id: journal.sessions.newId() });
  const read = () =>
    Promise.all([
      journal.sessions.list(gameId),
      journal.entries.list(gameId),
      journal.places.list(gameId),
      journal.goings.list(gameId),
    ]);
  const recap = async () => buildRecap(...(await read()));
  const going = async () => {
    const [sessions, entries, , goings] = await read();
    const found = goingOf(sessions, goings, entries);
    return found && wordsOfGoing(found);
  };
  return { journal, gameId, add, stop, read, recap, going };
}

const linesIn = ({ sections }: Awaited<ReturnType<typeof buildRecap>>) =>
  Object.fromEntries(sections.map(({ id, lines }) => [id, lines.map(({ text }) => text)]));

it('keeps where the player is going until they say something else, and takes one back', async () => {
  const { journal, gameId, stop, going } = await start();
  expect(await going()).toBeNull();
  const first = await stop({ notes: 'Got in', nextStep: 'Look around the mill' });
  expect(await going()).toBe('Look around the mill');
  // Nothing about it means it stays.
  await stop({ notes: 'Fought a crab' });
  expect(await going()).toBe('Look around the mill');

  const between = await journal.goings.set(gameId, { text: ' To the pier ', todoId: null });
  expect(await going()).toBe('To the pier');
  const nowhere = await journal.goings.set(gameId, { text: ' ', todoId: null });
  expect(await going()).toBeNull();
  await journal.goings.takeBack(nowhere);
  expect(await going()).toBe('To the pier');
  await journal.goings.takeBack(between);
  await journal.sessions.edit(first.id, { ...first, nextStep: 'Leave the mill' });
  expect(await going()).toBe('Leave the mill');
  await journal.sessions.remove(first.id);
  expect(await going()).toBeNull();
  await expect(journal.goings.set(gameId, { text: 'x'.repeat(2_001), todoId: null })).rejects.toThrow(
    'Keep each part under',
  );
  await journal.close();
});

it('goes to a to-do, which counts as done once it is ticked', async () => {
  const { journal, gameId, add, stop, read, recap, going } = await start();
  const oren = await add('todo', 'Ask **Oren** about the key');
  const spiders = await add('todo', 'Find spiders');
  const note = await add('note', 'It rains');
  await expect(stop({ nextTodoId: note.id })).rejects.toThrow('no longer here');
  const session = await stop({ notes: 'Got in', nextTodoId: oren.id });
  expect(session).toMatchObject({ nextStep: null, nextTodoId: oren.id });

  const before = await recap();
  expect(linesIn(before)).toEqual({
    notes: ['Got in'],
    next: ['Ask Oren about the key'],
    todos: ['Find spiders'],
  });
  // What was done always comes before where to go.
  expect(before.sections.map(({ id }) => id).slice(0, 2)).toEqual(['notes', 'next']);
  const [sessions, entries, places, goings] = await read();
  expect(narrate('quick', sessions, entries, places, goings).map(({ text }) => text)).toEqual([
    'What you did: Got in.',
    'Where you were going: Ask Oren about the key.',
  ]);
  expect(glanceNext(sessions, entries, places, goings)).toEqual({
    nextLabel: 'Where you were going',
    next: 'Ask Oren about the key',
  });

  await journal.entries.setDone(oren.id, true);
  const after = await recap();
  expect(linesIn(after)).toEqual({
    notes: ['Got in'],
    finished: ['Ask Oren about the key'],
    todos: ['Find spiders'],
  });
  expect(after.going?.todo?.doneAt).toBeTruthy();
  await journal.goings.set(gameId, { text: null, todoId: spiders.id });
  expect(linesIn(await recap())).toEqual({
    notes: ['Got in'],
    finished: ['Ask Oren about the key'],
    next: ['Find spiders'],
  });

  // Deleted for good, there is nowhere to go, and nothing older comes back.
  await journal.entries.remove(spiders.id);
  expect(await going()).toBeNull();
  await journal.entries.restore(spiders.id);
  expect(await going()).toBe('Find spiders');
  await journal.entries.remove(spiders.id);
  await journal.trash.erase('entry', spiders.id);
  expect(await going()).toBeNull();
  await journal.close();
});

it('changes the to-do a session leads to, and forgets it with the session', async () => {
  const { journal, add, stop, going } = await start();
  const [one, two] = [await add('todo', 'One'), await add('todo', 'Two')];
  const session = await stop({ nextTodoId: one.id });
  expect((await journal.sessions.edit(session.id, { ...session, nextTodoId: two.id })).nextTodoId).toBe(
    two.id,
  );
  // Typing wins, so there are never two.
  const typed = await journal.sessions.edit(session.id, { ...session, nextStep: 'Home' });
  expect(typed).toMatchObject({ nextStep: 'Home', nextTodoId: null });
  await journal.sessions.edit(session.id, { ...typed, nextStep: null, nextTodoId: one.id });
  expect(await going()).toBe('One');
  await journal.sessions.remove(session.id);
  await journal.trash.erase('session', session.id);
  expect(await going()).toBeNull();
  await journal.close();
});

it('keeps each playthrough going its own way, and comes along in a backup', async () => {
  const { journal, gameId, going } = await start();
  await journal.goings.set(gameId, { text: 'To the pier', todoId: null });
  const { before } = await journal.playthroughs.start(gameId, {
    kind: 'newGamePlus',
    name: null,
    keepLinks: true,
  } as Parameters<Journal['playthroughs']['start']>[1]);
  expect(await going()).toBeNull();
  await journal.playthroughs.switchTo(before);
  expect(await going()).toBe('To the pier');

  expect(await readableCopy(journal)).toContain('## Where I was going\n\n- To the pier');
  const other = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await other.backup.restore(await journal.backup.create());
  expect(await other.goings.list(gameId)).toEqual(await journal.goings.list(gameId));
  await other.close();
  await journal.close();
});

it('never says a hidden to-do or a hidden step out loud, or outside the app', async () => {
  const { journal, gameId, add, stop, read, going } = await start();
  const secret = await add('todo', 'Betray Oren');
  await stop({ notes: 'Got in', nextTodoId: secret.id });
  await journal.hidden.set(gameId, 'entry', secret.id, { parts: ['text'], label: null });
  expect(await going()).toBe('Hidden to-do');
  const [sessions, entries, places, goings] = await read();
  expect(JSON.stringify(sessions)).not.toContain('Betray');
  expect(glanceNext(sessions, entries, places, goings).next).not.toBe('Hidden to-do');
  expect(await readableCopy(journal)).not.toMatch(/Betray|Hidden to-do/);

  const session = await stop({ notes: 'Went on', nextStep: 'Trust nobody' });
  await journal.hidden.set(gameId, 'session', session.id, { parts: ['nextStep'], label: null });
  // An older one would be wrong by now.
  expect(await going()).toBeNull();
  await journal.close();
});

it('finds what an item, or something that was done, may be for by the words that matter', () => {
  const things = { kind: 'discovery', discoveryType: 'item', doneAt: null, hidden: [], discoveryIds: [] };
  const note = (needs: string | null) =>
    ({
      ...blankEntry,
      ...things,
      id: 'note',
      discoveryType: 'mystery',
      text: 'Gate',
      needs,
    }) as unknown as Entry;
  const helps = (thing: Partial<Entry>, needs: string | null) =>
    maySolve(note(needs), [{ ...blankEntry, ...things, id: 'thing', ...thing } as unknown as Entry], []);
  expect(helps({ text: 'Mill key' }, 'A little key')).toBe(true);
  expect(helps({ text: 'Three brass keys' }, 'the brass KEY')).toBe(true);
  expect(helps({ text: 'Écluse lever' }, 'ecluse')).toBe(true);
  expect(helps({ text: 'The lamp of the sea' }, 'Something to open the door with')).toBe(false);
  expect(helps({ text: 'Rope' }, null)).toBe(false);
  // Another name counts, unless the name is hidden.
  expect(helps({ text: 'Rusted thing', aliases: ['Sluice wheel'] }, 'A wheel')).toBe(true);
  expect(helps({ text: 'Wheel', hidden: ['text'] }, 'A wheel')).toBe(false);

  const todo = { kind: 'todo', discoveryType: null } as const;
  const done = { ...todo, doneAt: '2026-01-01T10:00:00.000Z' };
  expect(helps({ ...done, text: 'Beat the priest' }, 'After I beat the priest')).toBe(true);
  expect(helps({ ...todo, text: 'Beat the priest' }, 'After I beat the priest')).toBe(false);
  expect(helps({ ...done, text: 'Buy rope at the docks' }, 'Rope')).toBe(true);
  // One word of many is too little for something that was done.
  expect(helps({ ...done, text: 'Find a key for Orla' }, 'The mill key')).toBe(false);
});

const mapWith = (fog: GameMap['fog'], needs = 'A mill key'): GameMap => {
  const drawing = {
    ...emptyDrawing(sheetSize),
    shapes: [{ kind: 'stamp' as const, icon: 'door' as const, x: 5, y: 6, state: 'locked' as const, needs }],
  };
  return {
    id: 'm',
    name: 'Mill',
    canvas: null,
    drawing,
    fog,
    hidden: [],
    pictureId: sheet,
  } as unknown as GameMap;
};

it('suggests where to try an item, and remembers where not', async () => {
  const { journal, gameId, add } = await start();
  const key = await add('discovery', 'Mill key', { discoveryType: 'item' });
  const chest = await add('discovery', 'Small chest', { discoveryType: 'mystery', needs: 'A little key' });
  const gate = await add('discovery', 'Gate', { discoveryType: 'mystery', discoveryIds: [key.id] });
  const solved = await add('discovery', 'Old lock', { discoveryType: 'mystery', needs: 'A key' });
  await journal.entries.setDone(solved.id, true);
  const all = () => journal.entries.list(gameId);
  const named = (entries: Entry[]) => entries.map(({ text }) => text).sort();
  const maps = [mapWith(null)];

  expect(named(triesFor(key, await all(), maps).notes)).toEqual(['Gate', 'Small chest']);
  expect(triesFor(key, await all(), maps).doors).toHaveLength(1);
  // Nobody has been to that door yet.
  expect(triesFor(key, await all(), [mapWith(fullFog(sheetSize))]).doors).toEqual([]);
  // A mystery is nothing to try somewhere.
  expect(triesFor(chest, await all(), maps)).toEqual({ doors: [], notes: [] });

  // The map gets larger to the left, and the door is still the same one.
  const [shut] = shutDoors(maps);
  const id = await journal.goings.setNotHere(gameId, key.id, noteSpot(chest));
  const by = { left: 8, top: 8, right: 0, bottom: 0 };
  const grown = {
    ...maps[0],
    drawing: growDrawing(maps[0].drawing!, by),
    canvas: growCanvas(null, gridOf(sheetSize), by),
  };
  expect(doorSpot(shutDoors([grown])[0])).toEqual(doorSpot(shut));
  const waved = await journal.goings.notHere(gameId);
  expect(named(triesFor(key, await all(), maps, waved).notes)).toEqual(['Gate']);
  expect(maySolve(chest, await all(), waved)).toBe(false);
  expect(maySolve(gate, await all(), waved)).toBe(true);
  await journal.goings.putBackHere(id);
  expect(await journal.goings.notHere(gameId)).toEqual([]);

  // A name or a need that is hidden gives nothing away.
  await journal.hidden.set(gameId, 'entry', chest.id, { parts: ['needs'], label: null });
  expect(named(triesFor(key, await all(), []).notes)).toEqual(['Gate']);
  await journal.hidden.set(gameId, 'entry', key.id, { parts: ['text'], label: 'A key' });
  const [hiddenKey] = (await all()).filter((entry) => entry.id === key.id);
  expect(triesFor(hiddenKey, await all(), maps).doors).toEqual([]);
  await journal.close();
});
