import {
  cardSize,
  fitBoard,
  freeSpot,
  moveBoard,
  shapeStrings,
  toBoard,
  toScreen,
  type BoardView,
} from '@/domain/world/board';
import {
  blankConnection,
  describeConnection,
  parseConnection,
  stringLabel,
  twinOf,
  type ConnectionDetails,
} from '@/domain/world/connection';
import { blankEntry } from '@/domain/journal/entry';
import { hideableParts } from '@/domain/journal/hidden';
import { blankPerson } from '@/domain/world/person';
import { search } from '@/domain/journal/search';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const person = (name: string, kind: 'person' | 'group' = 'person') =>
    journal.people.add(gameId, { ...blankPerson, name, kind });
  const [mira, oren, guild] = [await person('Mira'), await person('Oren'), await person('Guild', 'group')];
  const connect = async (part: Partial<ConnectionDetails>) =>
    (
      await journal.connections.add(gameId, {
        ...blankConnection,
        fromId: mira,
        toId: oren,
        ...part,
      })
    ).id;
  const list = () => journal.connections.list(gameId);
  const board = () => journal.connections.board(gameId);
  return { journal, gameId, mira, oren, guild, person, connect, list, board };
}

describe('the board on the screen', () => {
  const box = { width: 382, height: 560 };

  it('keeps what is between two fingers between them, and a card under the finger', () => {
    const view: BoardView = { x: 40, y: -10, zoom: 1 };
    const at = { x: 100, y: 200 };
    const held = toBoard(view, box, at);
    const next = moveBoard(box, view, { x: 30, y: 12, scale: 1.3, at });
    const now = toScreen(next, box, held);
    expect(now.x).toBeCloseTo(130);
    expect(now.y).toBeCloseTo(212);
  });

  it('shows every card at any size, and finds a spot where none is covered', () => {
    const cards: { x: number; y: number }[] = [];
    for (let count = 0; count < 30; count++) cards.push(freeSpot(cards, { x: 0, y: 0 }));
    for (const [index, a] of cards.entries()) {
      for (const b of cards.slice(index + 1)) {
        expect(Math.abs(a.x - b.x) >= cardSize.width || Math.abs(a.y - b.y) >= cardSize.height).toBe(true);
      }
    }
    const few = cards.slice(0, 6);
    for (const size of [box, { width: 840, height: 500 }]) {
      const view = fitBoard(few, size);
      for (const card of few) {
        const { x, y } = toScreen(view, size, card);
        expect(x).toBeGreaterThan((cardSize.width / 2) * view.zoom);
        expect(x).toBeLessThan(size.width - (cardSize.width / 2) * view.zoom);
        expect(y).toBeGreaterThan((cardSize.height / 2) * view.zoom);
        expect(y).toBeLessThan(size.height - (cardSize.height / 2) * view.zoom);
      }
    }
  });

  it('fans out several strings between the same two, whichever way they were drawn', () => {
    const cards = [
      { personId: 'a', x: 0, y: 0 },
      { personId: 'b', x: 400, y: 0 },
    ];
    const strings = shapeStrings(
      [
        { fromId: 'a', toId: 'b' },
        { fromId: 'b', toId: 'a' },
        { fromId: 'a', toId: 'b' },
        { fromId: 'a', toId: 'nobody' },
      ],
      cards,
    );
    const middles = strings.map(({ middle }) => Math.round(middle.y));
    expect(strings).toHaveLength(3);
    expect(new Set(middles).size).toBe(3);
    // It ends at the edge of a card, so an arrow is never under one.
    expect(strings[1].from.x).toBeGreaterThan(300);
    expect(strings[1].from.x).toBeLessThan(400 - cardSize.width / 2);
  });
});

describe('what a string says', () => {
  it('says in words what the line shows, and always labels a theory', () => {
    const ally = { ...blankConnection, kind: 'ally' } as const;
    expect(stringLabel(ally)).toBe('Ally');
    expect(stringLabel({ ...ally, certainty: 'suspected' })).toBe('Ally?');
    expect(
      stringLabel({
        ...ally,
        certainty: 'theory',
        isOver: true,
        label: 'Owes him',
      }),
    ).toBe('Theory: Was: Owes him');
    expect(describeConnection({ ...ally, certainty: 'theory', isOver: true })).toBe(
      'Ally, not anymore, a theory',
    );
  });

  it('refuses one end, the same end twice and very long words', () => {
    expect(() => parseConnection({ ...blankConnection, fromId: 'a' })).toThrow('both ends');
    expect(() => parseConnection({ ...blankConnection, fromId: 'a', toId: 'a' })).toThrow('themselves');
    expect(() =>
      parseConnection({
        ...blankConnection,
        fromId: 'a',
        toId: 'b',
        label: 'x'.repeat(61),
      }),
    ).toThrow('60 characters');
  });

  it('finds the same thing written twice, also the other way around', () => {
    const one = {
      ...blankConnection,
      fromId: 'a',
      toId: 'b',
      kind: 'ally',
    } as const;
    expect(twinOf({ ...one, fromId: 'b', toId: 'a' }, [one])).toBe(one);
    expect(twinOf({ ...one, kind: 'enemy' }, [one])).toBeUndefined();
    expect(twinOf({ ...one, toId: 'c' }, [one])).toBeUndefined();
  });
});

// Case H of the brief.
it('connects two characters with proof, moves both, turns it around, reopens and removes only the string', async () => {
  const { journal, gameId, mira, oren } = await start();
  const clue = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'discovery',
    text: 'Same ring on both hands',
  });
  const { id, added } = await journal.connections.add(gameId, {
    ...blankConnection,
    fromId: mira,
    toId: oren,
    certainty: 'suspected',
    entryIds: [clue.id],
  });
  expect(added).toEqual([mira, oren]);
  await journal.connections.moveCard(gameId, mira, { x: -200, y: 40 });
  await journal.connections.moveCard(gameId, oren, { x: 220, y: 90 });
  const [saved] = await journal.connections.list(gameId);
  const before = await journal.connections.edit(id, {
    ...saved,
    fromId: oren,
    toId: mira,
    points: true,
  });
  expect(before).toMatchObject({ fromId: mira, toId: oren, points: false });
  await journal.connections.setView(gameId, { x: 12, y: 34, zoom: 0.8 });
  await journal.close();

  const again = await open('later');
  const { cards, view } = await again.connections.board(gameId);
  expect(view).toEqual({ x: 12, y: 34, zoom: 0.8 });
  expect(cards).toEqual([
    { personId: mira, x: -200, y: 40 },
    { personId: oren, x: 220, y: 90 },
  ]);
  const [string] = await again.connections.list(gameId);
  expect(string).toMatchObject({
    fromId: oren,
    toId: mira,
    points: true,
    certainty: 'suspected',
  });
  expect(string.entryIds).toEqual([clue.id]);

  await again.connections.remove(id);
  expect(await again.connections.list(gameId)).toEqual([]);
  expect(await again.people.list(gameId)).toHaveLength(3);
  expect(await again.entries.find(clue.id)).toBeTruthy();
  await again.connections.restore(id);
  expect((await again.connections.list(gameId))[0].entryIds).toEqual([clue.id]);
  await again.close();
});

it('takes a card off without touching the character or the string, and puts it back in place', async () => {
  const { journal, gameId, mira, oren, guild, connect, list, board } = await start();
  await connect({});
  expect(
    await journal.connections.addCards(gameId, [mira, oren, guild], {
      x: 0,
      y: 0,
    }),
  ).toEqual([guild]);
  const { cards } = await board();
  const mine = cards.find(({ personId }) => personId === mira)!;
  await journal.connections.removeCards(gameId, [mira]);
  expect((await board()).cards.map(({ personId }) => personId)).toEqual([oren, guild]);
  expect(await list()).toHaveLength(1);
  await journal.connections.moveCard(gameId, mira, mine);
  expect((await board()).cards).toContainEqual(mine);
  await journal.close();
});

it('waits for someone deleted, and goes for good with them', async () => {
  const { journal, gameId, mira, connect, list, board } = await start();
  const id = await connect({ label: 'Raised him' });
  await journal.people.remove(mira);
  expect(await list()).toEqual([]);
  expect((await board()).cards).toHaveLength(1);
  await journal.people.restore(mira);
  expect(await list()).toHaveLength(1);

  await journal.connections.remove(id);
  expect((await journal.trash.list()).map(({ kind, title }) => [kind, title])).toEqual([
    ['connection', 'Raised him'],
  ]);
  await journal.people.remove(mira);
  // Its end comes back along with it.
  await journal.trash.restore('connection', id);
  expect(await list()).toHaveLength(1);
  await journal.people.remove(mira);
  await journal.trash.erase('person', mira);
  expect(await list()).toEqual([]);
  expect((await board()).cards).toHaveLength(1);
  await journal.games.remove(gameId);
  await journal.trash.eraseAll();
  await journal.close();
});

it('keeps proof that is deleted for when it comes back', async () => {
  const { journal, gameId, mira, oren, connect, list } = await start();
  const { id: note } = await journal.entries.add({ gameId, kind: 'note', text: 'A letter' });
  const id = await connect({ entryIds: [note] });
  await journal.entries.remove(note);
  const change = { ...blankConnection, fromId: mira, toId: oren, kind: 'love' as const, entryIds: [] };
  await journal.connections.edit(id, change);
  await journal.entries.restore(note);
  expect((await list())[0]).toMatchObject({ kind: 'love', entryIds: [note] });
  // Undo of a change can still name a note that was deleted since.
  const before = await journal.connections.edit(id, { ...change, entryIds: [note] });
  await journal.entries.remove(note);
  await journal.connections.edit(id, before);
  await journal.entries.restore(note);
  expect((await list())[0].entryIds).toEqual([note]);
  await journal.close();
});

it('refuses someone from another game or playthrough', async () => {
  const { journal, gameId, mira, connect } = await start();
  const other = await journal.games.add({ title: 'Tidewatch' });
  const stranger = await journal.people.add(other.id, {
    ...blankPerson,
    name: 'Stranger',
  });
  await expect(connect({ toId: stranger })).rejects.toThrow('no longer in this game');
  await expect(journal.connections.addCards(gameId, [stranger], { x: 0, y: 0 })).rejects.toThrow();
  await expect(journal.connections.moveCard(gameId, stranger, { x: 0, y: 0 })).rejects.toThrow();
  await expect(
    journal.connections.add(other.id, {
      ...blankConnection,
      fromId: mira,
      toId: stranger,
    }),
  ).rejects.toThrow();
  await journal.close();
});

describe('spoilers', () => {
  const secret = {
    label: 'Secret twins',
    notes: 'Same birthmark',
    kind: 'family',
    color: 'red',
    points: true,
  } as const;

  it('gives away nothing about a hidden connection, not even its ends', async () => {
    const { journal, gameId, connect, list } = await start();
    const id = await connect(secret);
    await journal.hidden.set(gameId, 'connection', id, {
      parts: Object.keys(hideableParts.connection),
      label: null,
    });
    const [found] = await list();
    expect(found).toMatchObject({
      fromId: '',
      toId: '',
      label: 'Hidden connection',
      kind: 'other',
      color: null,
      points: false,
      notes: null,
    });
    expect(search(await journal.search.records(), 'twins')).toEqual([]);
    expect(search(await journal.search.records(), 'hidden')).toEqual([]);
    const text = await readableCopy(journal, gameId);
    expect(text).not.toMatch(/twins|birthmark|## Connections/i);
    expect(await journal.connections.reveal(id)).toMatchObject(secret);
    await journal.connections.remove(id);
    expect((await journal.trash.list())[0].title).toBe('Hidden connection');
    await journal.close();
  });

  it('hides only what it is, with the color and line that say the same', async () => {
    const { journal, gameId, mira, oren, connect, list } = await start();
    const id = await connect({ ...secret, certainty: 'theory' });
    await journal.hidden.set(gameId, 'connection', id, {
      parts: ['label'],
      label: 'Something',
    });
    expect((await list())[0]).toMatchObject({
      fromId: mira,
      toId: oren,
      label: 'Something',
      kind: 'other',
      color: null,
      certainty: 'known',
      points: false,
    });
    await journal.close();
  });

  it('leaves out every string of someone whose connections are hidden, on both ends', async () => {
    const { journal, gameId, mira, oren, guild, connect, list } = await start();
    await connect(secret);
    await connect({ fromId: guild, toId: oren, kind: 'enemy' });
    await journal.hidden.set(gameId, 'person', mira, {
      parts: ['connections'],
      label: null,
    });
    expect((await list()).map(({ fromId }) => fromId)).toEqual([guild]);
    expect(await journal.connections.list(gameId, mira)).toHaveLength(2);
    expect(await journal.connections.list(gameId, oren)).toHaveLength(1);
    expect(search(await journal.search.records(), 'twins')).toEqual([]);
    expect(await readableCopy(journal, gameId)).not.toMatch(/twins/i);
    await journal.close();
  });

  it('leaves out proof whose people are hidden, and keeps it when the string is changed', async () => {
    const { journal, gameId, mira, connect, list } = await start();
    const clue = await journal.entries.add({
      ...blankEntry,
      gameId,
      kind: 'note',
      text: 'Ring',
      personIds: [mira],
    });
    const id = await connect({ entryIds: [clue.id] });
    await journal.hidden.set(gameId, 'entry', clue.id, {
      parts: ['people'],
      label: null,
    });
    const [shown] = await list();
    expect(shown.entryIds).toEqual([]);
    await journal.connections.edit(id, { ...shown, kind: 'love' });
    expect((await journal.connections.reveal(id))!.entryIds).toEqual([clue.id]);
    await journal.close();
  });

  it('never names a hidden character in the text to share', async () => {
    const { journal, gameId, mira, connect } = await start();
    await connect({ kind: 'ally' });
    expect(await readableCopy(journal, gameId)).toContain('- Mira – Oren: Ally');
    await journal.hidden.set(gameId, 'person', mira, {
      parts: ['name'],
      label: 'The masked one',
    });
    expect(await readableCopy(journal, gameId)).not.toMatch(/## Connections|masked/);
    await journal.close();
  });
});

it('comes back whole from a backup', async () => {
  const { journal, gameId, mira, connect, list, board } = await start();
  const clue = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'note',
    text: 'Ring',
  });
  await connect({ label: 'Twins', entryIds: [clue.id] });
  await journal.connections.moveCard(gameId, mira, { x: 5, y: 6 });
  const [strings, cards] = [await list(), await board()];
  const file = await journal.backup.create();
  await journal.connections.remove(strings[0].id);
  await journal.connections.removeCards(gameId, [mira]);
  expect((await journal.backup.preview(file)).comesBack).toBe('1 connection');
  await journal.backup.restore(file);
  expect(await list()).toEqual(strings);
  expect(await board()).toEqual(cards);
  await journal.close();
});

it('keeps each playthrough to its own board', async () => {
  const { journal, gameId, connect, list, board } = await start();
  await connect({});
  const strings = await list();
  const { before } = await journal.playthroughs.start(gameId, {
    kind: 'replay',
    name: null,
    keepLinks: false,
  });
  expect(await list()).toEqual([]);
  expect(await board()).toEqual({ cards: [], view: null });
  await journal.playthroughs.switchTo(before);
  expect(await list()).toEqual(strings);
  await journal.close();
});
