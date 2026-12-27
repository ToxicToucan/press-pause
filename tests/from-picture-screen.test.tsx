import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/entry';
import { blankPerson } from '@/domain/person';
import type { Part } from '@/domain/screen-part';
import type { ScreenLine } from '@/domain/screen-text';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockRead = jest.fn();
jest.mock('@/state/read-screen', () => ({
  canReadScreens: true,
  readScreen: (...asked: unknown[]) => mockRead(...asked),
}));
const mockPick = jest.fn();
jest.mock('@/state/photos', () => ({
  ...jest.requireActual('@/state/photos'),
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

it('reads only the part inside the box, and goes back to all of it', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await press('Choose');
  await press('Read only a part');
  mockRead.mockImplementation(async (_: string, box: Part) => {
    expect(box).toEqual({ x: 500, y: 0, width: 500, height: 500 });
    return { ...size, lines: lines(['Copper Bell', 600, 90], ['Salt Ring', 600, 140]) };
  });
  // The page has to be measured before it can show the picture.
  const room = await screen.findByTestId('picture-room');
  await fireEvent(room, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 100 } } });
  const picture = await screen.findByTestId('screen-picture');
  await fireEvent(picture, 'accessibilityAction', { nativeEvent: { actionName: 'right' } });
  await button('Add 2');
  await screen.findByRole('checkbox', { name: 'Copper Bell' });
  expect(screen.queryByText(/Ether/)).toBeNull();
  await press('Whole picture');
  await button('Add 2, change 1');
  app.unmount();
});

it('keeps the list when the app closes', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/from-picture?kind=item` });
  await press('Choose');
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
  expect(screen.queryByText('Read only a part')).toBeNull();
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
