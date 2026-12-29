import { narrate } from '@/domain/listen/narration';
import { buildRecap } from '@/domain/sessions/recap';
import { nothingNew, describePlayTime, parsePlayTime, type SessionDetails } from '@/domain/sessions/session';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));

const blank: SessionDetails = {
  place: null,
  doing: null,
  nextStep: null,
  accomplished: null,
  notes: null,
  playedAt: '2026-01-01T20:00:00.000Z',
  minutes: null,
};

async function withGame(title = 'Lantern Hollow') {
  const journal = await open();
  const game = await journal.games.add({ title });
  return { journal, gameId: game.id };
}

it('keeps two sessions apart and saves a double tap once', async () => {
  const { journal, gameId } = await withGame();
  const first = { ...blank, id: 'one', gameId, place: 'Falls', minutes: 45 };
  await Promise.all([journal.sessions.add(first), journal.sessions.add(first)]);
  await journal.sessions.add({
    ...blank,
    id: 'two',
    gameId,
    place: 'Mill',
    playedAt: '2026-01-02T20:00:00.000Z',
  });
  expect((await journal.sessions.list(gameId)).map(({ place }) => place)).toEqual(['Mill', 'Falls']);
  await expect(journal.sessions.add({ ...blank, id: 'three', gameId, place: ' ' })).rejects.toThrow(
    'at least one',
  );
  await journal.close();
});

it('recovers a draft after the app is closed, without refreshing screens', async () => {
  const first = await open('a');
  const changed = jest.fn();
  first.onChange(changed);
  await first.drafts.set('stop,game', { ...blank, doing: 'Climbing the mi' });
  expect(changed).not.toHaveBeenCalled();
  await first.close();

  const second = await open('b');
  expect(await second.drafts.get('stop,game')).toMatchObject({ doing: 'Climbing the mi' });
  await second.drafts.clear('stop,game');
  expect(await second.drafts.get('stop,game')).toBeNull();
  await second.close();
});

it('walks through the first build demo', async () => {
  const { journal, gameId } = await withGame();
  const other = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ gameId: other.id, kind: 'todo', text: 'Not this game' });
  const door = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Weird door near waterfall',
    discoveryType: 'mystery',
    place: 'the falls ',
  });
  const key = await journal.entries.add({ gameId, kind: 'todo', text: 'Find the key' });
  await journal.entries.add({ gameId, kind: 'note', text: 'The ferryman talks at night' });
  const recap = async () => {
    const { sections } = buildRecap(await journal.sessions.list(gameId), await journal.entries.list(gameId));
    return Object.fromEntries(sections.map(({ id, lines }) => [id, lines.map(({ text }) => text)]));
  };

  // Before any stopping point, notes and open leads still help.
  expect(await recap()).toEqual({
    todos: ['Find the key'],
    elsewhere: ['Weird door near waterfall'],
    latest: ['The ferryman talks at night'],
  });

  await journal.sessions.add({
    ...blank,
    id: 'stop',
    gameId,
    place: 'The Falls',
    nextStep: 'Go behind the water',
  });
  expect(await recap()).toEqual({
    stopped: ['The Falls'],
    next: ['Go behind the water'],
    todos: ['Find the key'],
    here: ['Weird door near waterfall'],
  });

  await journal.entries.setDone(door.id, true);
  await journal.entries.setDone(key.id, true);
  expect(await recap()).toEqual({ stopped: ['The Falls'], next: ['Go behind the water'] });
  await journal.entries.setDone(door.id, false);
  expect((await recap()).here).toEqual(['Weird door near waterfall']);
  await journal.close();
});

it('keeps the last real note in the recap after a session with nothing to say', async () => {
  const { journal, gameId } = await withGame();
  const text = { place: null, doing: null, nextStep: null, accomplished: null, notes: null, minutes: 20 };
  const add = (id: string, day: number, part: object) =>
    journal.sessions.add({ ...text, ...part, id, gameId, playedAt: `2026-12-0${day}T12:00:00.000Z` });
  await add('quiet-1', 1, { notes: nothingNew });
  expect(buildRecap(await journal.sessions.list(gameId), [])).toMatchObject({
    session: null,
    latest: { id: 'quiet-1' },
    sections: [{ id: 'lately' }],
  });

  await add('real', 2, { place: 'The Falls', nextStep: 'Go behind the water' });
  await add('quiet-2', 3, { notes: nothingNew });
  await add('time-only', 4, {});
  const sessions = await journal.sessions.list(gameId);
  const { session, latest, sections } = buildRecap(sessions, []);
  expect([session?.id, latest?.id]).toEqual(['real', 'quiet-2']);
  expect(sections.map(({ lines }) => lines[0].text)).toEqual([
    nothingNew,
    'The Falls',
    'Go behind the water',
  ]);
  expect(narrate('quick', sessions, []).map((line) => line.text)).toEqual([
    'Last time: Played a bit, nothing noteworthy.',
    'You stopped in The Falls.',
    'Where you were going: Go behind the water.',
  ]);

  await add('only-notes', 5, { notes: 'Found a door' });
  const next = await journal.sessions.list(gameId);
  expect(narrate('quick', next, []).map((line) => line.text)).toEqual([
    'What you did: Found a door.',
    // It says nothing about where to go, so that is as it was.
    'Where you were going: Go behind the water.',
  ]);
  await journal.close();
});

it('shows three lines and says how many more there are', async () => {
  const { journal, gameId } = await withGame();
  for (const text of ['A', 'B', 'C', 'D', 'E']) await journal.entries.add({ gameId, kind: 'todo', text });
  const [section] = buildRecap([], await journal.entries.list(gameId)).sections;
  expect(section.lines.map(({ text }) => text)).toEqual(['E', 'D', 'C']);
  expect(section.more).toBe(2);
  await journal.close();
});

it('reads play time as typed', () => {
  expect(parsePlayTime('', ' ')).toBeNull();
  expect(parsePlayTime('1', '30')).toBe(90);
  expect(describePlayTime(90)).toBe('1 h 30 min');
  expect(() => parsePlayTime('two', '')).toThrow('whole hours');
});

it('saves a stopping point and lets go of its draft in one step, or does neither', async () => {
  const driver = openNodeDriver(path());
  let isFull = false;
  const journal = await openJournal(
    {
      ...driver,
      exec: async (sql) => {
        if (isFull && sql === 'COMMIT') throw new Error('database or disk is full');
        return driver.exec(sql);
      },
    },
    fakeTools(),
  );
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const draft = `stop/${gameId}`;
  const written = { ...blank, id: 'one', gameId, notes: 'Found a door', draft };
  await journal.drafts.set(draft, written);
  isFull = true;
  await expect(journal.sessions.add(written)).rejects.toThrow('full');
  expect(await journal.sessions.list(gameId)).toEqual([]);
  expect(await journal.drafts.get(draft)).toMatchObject({ notes: 'Found a door' });
  isFull = false;
  await journal.sessions.add(written);
  expect(await journal.sessions.list(gameId)).toHaveLength(1);
  expect(await journal.drafts.get(draft)).toBeNull();

  const edit = `stop/${gameId}/one`;
  await journal.drafts.set(edit, { notes: 'Found a gate' });
  await journal.sessions.edit('one', { ...blank, notes: 'Found a gate' }, edit);
  expect(await journal.drafts.get(edit)).toBeNull();
  await journal.playTime.start(gameId);
  await journal.drafts.set(draft, { ...blank, id: 'two' });
  await journal.playTime.end(gameId, draft);
  expect(await journal.drafts.get(draft)).toBeNull();
  await journal.close();
});

it('leaves a later session and its time alone when an old save is sent again', async () => {
  const { journal, gameId } = await withGame();
  const { sessions, playTime } = journal;
  await playTime.start(gameId);
  const first = { ...blank, id: 'one', gameId, notes: 'Found a door', minutes: 20, ends: true };
  await sessions.add(first);
  await playTime.start(gameId);
  const later = await playTime.find(gameId);
  expect(later.sitting).not.toBeNull();

  expect(await sessions.add(first)).toMatchObject({ id: 'one', notes: 'Found a door' });
  expect(await playTime.find(gameId)).toEqual(later);

  // Other words are not the same save. They end the session they were written in, and get a line of their own.
  const next = await sessions.add({ ...first, notes: 'The door was a trap', minutes: 35 });
  expect(next.id).not.toBe('one');
  const list = await sessions.list(gameId);
  expect(list.map(({ notes, minutes }) => [notes, minutes]).sort()).toEqual([
    ['Found a door', 20],
    ['The door was a trap', 35],
  ]);
  const { sitting, plays, otherMinutes } = await playTime.find(gameId);
  expect(sitting).toBeNull();
  // Each stretch of time belongs to its own note, so both count once.
  expect(plays).toEqual([]);
  expect(otherMinutes).toBe(55);
  await journal.close();
});

it('tells a draft that was saved after all from one with new words', async () => {
  const { journal, gameId } = await withGame();
  const { sessions } = journal;
  await sessions.add({ ...blank, id: 'one', gameId, notes: 'Found a door ' });
  const draft = { ...blank, notes: ' Found a door' };
  expect(await sessions.recognize('two', draft)).toBe('unsaved');
  expect(await sessions.recognize('one', draft)).toBe('saved');
  expect(await sessions.recognize('one', { ...draft, nextStep: 'Open it' })).toBe('changed');
  // A deleted one still has its id, and new words don't bring it back.
  await sessions.remove('one');
  expect(await sessions.add({ ...draft, id: 'one', gameId, notes: 'Another door' })).toMatchObject({
    notes: 'Another door',
  });
  expect((await sessions.list(gameId)).map(({ notes }) => notes)).toEqual(['Another door']);
  await journal.close();
});
