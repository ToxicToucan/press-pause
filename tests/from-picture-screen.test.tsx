import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import type { Part } from '@/domain/pictures/screen-part';
import type { ScreenLine } from '@/domain/pictures/screen-text';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockRead = jest.fn();
jest.mock('@/state/pictures/read-screen', () => ({
  canReadScreens: true,
  readScreen: (...asked: unknown[]) => mockRead(...asked),
}));
const mockPick = jest.fn();
jest.mock('@/state/pictures/photos', () => ({
  ...jest.requireActual('@/state/pictures/photos'),
  pickToRead: () => mockPick(),
  dropRead: () => undefined,
}));

const size = { width: 1000, height: 500 };
const lines = (...rows: [text: string, x: number, y: number][]): ScreenLine[] =>
  rows.map(([text, x, y]) => ({
    tries: [text],
    sureness: 1,
    corners: [x, y, x + text.length * 16, y, x + text.length * 16, y + 30, x, y + 30],
  }));
const bag = lines(
  ['Items', 40, 10],
  ['Potion x3', 40, 90],
  ['Ether x4', 40, 140],
  ['Iron Key', 40, 190],
  ['Moon Shard', 40, 240],
  ['Old Map', 40, 290],
);

beforeEach(() => {
  tools = fakeTools();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  mockPick.mockResolvedValue('file:///cache/screen.jpg');
  mockRead.mockResolvedValue({ ...size, lines: bag });
});

/** One for the whole test, or the IDs would start over each time the journal opens. */
let tools = fakeTools();

async function withJournal<T>(work: (journal: Journal) => Promise<T>): Promise<T> {
  const journal = await openJournal(openNodeDriver(path()), tools);
  try {
    return await work(journal);
  } finally {
    await journal.close();
  }
}
const start = () =>
  withJournal(async (journal) => {
    const { id } = await journal.games.add({ title: 'Lantern Hollow' });
    const item = (text: string, count: number | null) =>
      journal.entries.add({
        gameId: id,
        kind: 'discovery',
        discoveryType: 'item',
        text,
        counter: { ...blankEntry.counter, count },
      });
    await item('Potion', 5);
    await item('Iron Key', null);
    await item('Moon Shards', null);
    return id;
  });
const items = (id: string) =>
  withJournal(async (journal) =>
    (await journal.entries.list(id))
      .map(({ text, counter }) => (counter.count === null ? text : `${text} ${counter.count}`))
      .sort(),
  );
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string) => fireEvent.press(await button(name));

it('logs the items of a picture, warns about the ones that are there, and undoes all of it', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=item` });
  await press('From a picture');
  await press('Choose');
  await press('Use all of it');
  // Nothing is saved by reading.
  await button('Add 2, change 1');
  expect(screen.getByRole('checkbox', { name: 'Potion ×3, Change 5 to 3.' })).toBeChecked();
  expect(screen.getByText('Nothing changes')).toBeTruthy();
  expect(screen.getByText(/One name still needs your answer/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Same one' }));
  await waitFor(() => expect(screen.queryByText(/still needs your answer/)).toBeNull());

  await press('Change Old Map');
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Torn Map');
  await fireEvent.changeText(await screen.findByLabelText('How many'), '2');
  await press('Done');
  await screen.findByRole('checkbox', { name: 'Torn Map ×2' });

  await press('Add 2, change 1');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await screen.findByText('Added 2 items. Changed 1');
  expect(await items(id)).toEqual(['Ether 4', 'Iron Key', 'Moon Shards', 'Potion 3', 'Torn Map 2']);
  // The list in the app is in the order of the screen, with the amounts at the side.
  const rows = await screen.findAllByRole('button', { name: /of them/ });
  expect(within(rows[0]).getByText('Ether')).toBeTruthy();
  await fireEvent.press(screen.getByText('Undo'));
  await screen.findByRole('button', { name: /^Potion\. 5 of them/ });
  expect(await items(id)).toEqual(['Iron Key', 'Moon Shards', 'Potion 5']);
  app.unmount();
});

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 528, height: 278 } } };
/** The picture is 1000 by 500 and lies at half its size, 14 points from the edges. */
async function drag(from: [number, number], to: [number, number]) {
  const areas = screen.getByTestId('screen-areas');
  const at = ([x, y]: [number, number]) => ({
    nativeEvent: { locationX: x, locationY: y, pageX: x + 40, pageY: y + 90, touches: [{}] },
  });
  await fireEvent(areas, 'responderGrant', at(from));
  await fireEvent(areas, 'responderMove', at(to));
  await fireEvent(areas, 'responderRelease', at(to));
}

it('reads as many boxes as the player draws, all at once', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await press('Choose');
  await button('Use all of it');
  await fireEvent(screen.getByTestId('screen-areas'), 'layout', layout);
  await drag([264, 14], [514, 114]);
  await button('Read 1 box');
  await drag([264, 150], [514, 250]);
  await drag([20, 150], [200, 250]);
  await button('Read 3 boxes');
  // The X of the third, then the second one moves down and its corner makes it smaller.
  await drag([200, 150], [200, 150]);
  await button('Read 2 boxes');
  await drag([400, 200], [400, 214]);
  await drag([264, 264], [314, 244]);
  // A finger that only taps draws nothing.
  await drag([60, 60], [62, 61]);
  await button('Read 2 boxes');

  const asked: Part[] = [];
  mockRead.mockImplementation(async (_: string, box: Part) => {
    asked.push(box);
    const [name, y] = box.y === 0 ? ['Copper Bell', 90] : ['Salt Ring', 400];
    return { ...size, lines: lines([name as string, 650, y as number]) };
  });
  await press('Read 2 boxes');
  await button('Add 2');
  expect(asked).toEqual([
    { x: 500, y: 0, width: 500, height: 200 },
    { x: 600, y: 300, width: 400, height: 160 },
  ]);
  await screen.findByRole('checkbox', { name: 'Copper Bell' });
  await screen.findByRole('checkbox', { name: 'Salt Ring' });
  // What is outside the boxes can still be picked.
  await fireEvent.press(screen.getByText(/^Show \d+ other words/));
  await screen.findByRole('checkbox', { name: 'Ether' });

  // Going back without reading changes nothing, and without boxes it is the whole picture again.
  await press('Choose what to read');
  await press('Remove boxes');
  await press('Back');
  await button('Add 2');
  await press('Choose what to read');
  await press('Remove boxes');
  await press('Use all of it');
  await button('Add 2, change 1');
  expect(asked).toHaveLength(2);
  app.unmount();
});

it('makes the picture larger with two fingers, and has the boxes for VoiceOver', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await press('Choose');
  await button('Use all of it');
  const areas = screen.getByTestId('screen-areas');
  await fireEvent(areas, 'layout', layout);
  const two = (apart: number) => ({
    nativeEvent: {
      locationX: 264,
      locationY: 139,
      pageX: 264,
      pageY: 139,
      touches: [
        { pageX: 264 - apart, pageY: 139 },
        { pageX: 264 + apart, pageY: 139 },
      ],
    },
  });
  await fireEvent(areas, 'responderGrant', two(50));
  await fireEvent(areas, 'responderMove', two(50));
  await fireEvent(areas, 'responderMove', two(100));
  await fireEvent(areas, 'responderRelease', two(100));
  expect(screen.queryByTestId('reading-box')).toBeNull();
  // Twice as large, so the same way across the screen is half as much of the picture.
  await drag([264, 139], [364, 239]);
  mockRead.mockResolvedValue({ ...size, lines: [] });
  await press('Read 1 box');
  expect(mockRead).toHaveBeenLastCalledWith(expect.anything(), { x: 500, y: 250, width: 100, height: 100 });

  await press('Choose what to read');
  const act = (actionName: string) =>
    fireEvent(screen.getByTestId('screen-areas'), 'accessibilityAction', { nativeEvent: { actionName } });
  await act('left');
  await button('Read 2 boxes');
  await act('last');
  await button('Read 1 box');
  await act('none');
  await button('Use all of it');
  app.unmount();
});

it('opens a list that build 103 left behind', async () => {
  const id = await start();
  const part = { box: { x: 0, y: 0, width: 1000, height: 170 }, lines: bag.slice(0, 2) };
  const left = { address: 'file:///cache/screen.jpg', size, lines: bag, part, choices: {} };
  await withJournal(({ drafts }) => drafts.set(`from-picture/${id}/item`, left));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await button('Change 1');
  await press('Choose what to read');
  await button('Read 1 box');
  app.unmount();
});

it('keeps the list when the app closes', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await press('Choose');
  await press('Use all of it');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Ether ×4' }));
  await button('Add 1, change 1');
  app.unmount();
  const kept = await withJournal(({ drafts }) => drafts.get(`from-picture/${id}/item`));
  expect(kept).toMatchObject({ lines: bag, choices: { Ether: { ticked: false } } });
});

it('opens with the list from last time, and gives it up with Cancel', async () => {
  const id = await start();
  const left = { address: null, size, lines: bag, part: null, choices: { Ether: { ticked: false } } };
  await withJournal(({ drafts }) => drafts.set(`from-picture/${id}/item`, left));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=item` });
  await press('From a picture');
  await button('Add 1, change 1');
  // Without the picture there is nothing to drag a box on.
  expect(screen.queryByText('Choose what to read')).toBeNull();
  await press('Cancel');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await press('From a picture');
  await button('Choose');
  app.unmount();
  expect(await items(id)).toHaveLength(3);
});

it('says when nothing was found, and when it can’t be read', async () => {
  const id = await start();
  mockRead.mockRejectedValueOnce(new Error('nilError')).mockResolvedValue({ ...size, lines: [] });
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=power` });
  await screen.findByText('Add powers from a picture');
  await press('Choose');
  await screen.findByText('That picture can’t be read. Try another one.');
  await press('Choose');
  await press('Use all of it');
  await screen.findByText(/No words found/);
  expect(await button('Nothing to add')).toBeDisabled();
  app.unmount();
});

it('knows characters by any of their names, and never tells of a hidden one', async () => {
  const id = await start();
  await withJournal(async ({ people, hidden }) => {
    await people.add(id, { ...blankPerson, name: 'Spider Faces', aliases: ['Oscar Finch'] });
    const maren = await people.add(id, { ...blankPerson, name: 'Maren Vale' });
    await hidden.set(id, 'person', maren, { parts: ['name'], label: null });
  });
  mockRead.mockResolvedValue({
    ...size,
    lines: lines(['Oscar Finch', 40, 90], ['Maren Vale', 40, 140], ['Tilda', 40, 190]),
  });
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=person` });
  await press('Choose');
  await press('Use all of it');
  await press('Add 2');
  await screen.findByText('Added 2 characters');
  expect(await withJournal(({ people }) => people.list(id))).toHaveLength(4);
  app.unmount();
});

it('saves places and powers too, all or nothing', async () => {
  const id = await start();
  await withJournal(async (journal) => {
    const names = ['Castle', 'Docks'].map((name) => ({ name, amount: null, about: 'Wet' }));
    const saved = await journal.screenNames.save(id, 'place', { names, amounts: [] });
    expect((await journal.places.list(id)).map(({ name, notes }) => [name, notes])).toEqual([
      ['Castle', 'Wet'],
      ['Docks', 'Wet'],
    ]);
    // A second Castle is refused, and then nothing of that save stays.
    const more = [{ name: 'Harbor', amount: null, about: null }, names[0]];
    await expect(journal.screenNames.save(id, 'place', { names: more, amounts: [] })).rejects.toThrow();
    expect(await journal.places.list(id)).toHaveLength(2);
    await journal.screenNames.undo(saved);
    expect(await journal.places.list(id)).toEqual([]);

    await journal.screenNames.save(id, 'power', { names: names.slice(0, 1), amounts: [] });
    const [power] = await journal.entries.list(id);
    expect(power).toMatchObject({
      text: 'Castle',
      details: 'Wet',
      discoveryType: 'power',
      counter: { count: null },
    });
  });
});

it('keeps an amount through the form and into another category', async () => {
  const id = await start();
  const potion = await withJournal(async ({ entries }) =>
    (await entries.list(id)).find(({ text }) => text === 'Potion')!,
  );
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?entry=${potion.id}` });
  const amount = await screen.findByLabelText('How many');
  expect(amount.props.value).toBe('5');
  await fireEvent.changeText(amount, '8');
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Save' }))[0]);
  await waitFor(() => expect(app.getPathname()).not.toContain('write'));
  expect(await items(id)).toContain('Potion 8');
  app.unmount();
});
