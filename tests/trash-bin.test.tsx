import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
// Nothing has a size in tests, so everything that is asked for is at the bottom, as the bin is.
jest.mock('@/components/ui/rect', () => ({
  rectOf: (view: unknown) => (view ? { x: 200, y: 700, width: 84, height: 72 } : null),
}));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const openOff = () => openJournal(openNodeDriver(path()), fakeTools());
/** With the switch on, because these tests are about the bin. */
const open = async () => {
  const journal = await openOff();
  await journal.settings.set('trashBin', 'on');
  return journal;
};
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const at = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } });
const overBin = [240, 730] as const;

/** Holds what has this text, drags it there and lets go. `seen` runs just before that. */
async function drag(text: string, to: readonly [number, number], seen?: () => void) {
  const thing = (await screen.findAllByText(text)).at(-1)!;
  await fireEvent(thing, 'touchStart', at(60, 300));
  await fireEvent(thing, 'longPress');
  await fireEvent(thing, 'touchMove', at(60, 340));
  // Drawn by now, so the finger can reach it.
  await fireEvent(thing, 'touchMove', at(...to));
  seen?.();
  await fireEvent(thing, 'touchEnd', at(...to));
}
const bin = () => screen.queryAllByTestId('trash-bin', { includeHiddenElements: true });
const says = (label: string) => () => {
  expect(bin()).toHaveLength(1);
  expect(screen.getByText(label, { includeHiddenElements: true })).toBeTruthy();
};

it('takes a game out of Up next, and only when it is let go over the bin', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const { id: other } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.saveQueue([id, other]);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/up-next' });
  const out = { name: 'Take Tidewatch out' };
  await screen.findByRole('button', out);
  expect(bin()).toHaveLength(0);
  await drag('Tidewatch', [60, 500], says('Take out'));
  expect(bin()).toHaveLength(0);
  expect(screen.getByRole('button', out)).toBeTruthy();
  await drag('Tidewatch', overBin, says('Take out'));
  await waitFor(() => expect(screen.queryByRole('button', out)).toBeNull());
  expect(bin()).toHaveLength(0);
  await press('Undo');
  expect(await screen.findByRole('button', out)).toBeTruthy();
  await act(async () => app.unmount());
  const after = await open();
  expect((await after.games.list()).map(({ title }) => title).sort()).toEqual(['Glass Orchard', 'Tidewatch']);
  await after.close();
});

it('has no bin until the switch is on, and then nothing is taken away by dragging', async () => {
  const journal = await openOff();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.saveQueue([id]);
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const none = () => expect(bin()).toHaveLength(0);
  for (const [url, thing] of [
    ['/', 'Glass Orchard'],
    ['/up-next', 'Tidewatch'],
    [`/game/${id}`, 'Photos'],
  ] as const) {
    const app = await renderRouter('./src/app', { initialUrl: url });
    await drag(thing, overBin, none);
    none();
    expect(screen.queryByText(/^(Deleted|Took|Photos hidden)/)).toBeNull();
    await act(async () => app.unmount());
  }
  const app = await renderRouter('./src/app', { initialUrl: '/look' });
  const theSwitch = () => screen.getByRole('switch', { name: /^Trash bin while dragging/ });
  await screen.findByRole('switch', { name: /^Trash bin while dragging/ });
  await waitFor(() => expect(theSwitch().props.accessibilityState.checked).toBe(false));
  await fireEvent.press(theSwitch());
  await waitFor(() => expect(theSwitch().props.accessibilityState.checked).toBe(true));
  await act(async () => app.unmount());
  const after = await openOff();
  expect((await after.games.list()).find((game) => game.id === id)?.queuePosition).not.toBeNull();
  expect(await after.games.list()).toHaveLength(2);
  expect(await after.settings.get('trashBin')).toBe('on');
  await after.close();
});

it('deletes a game from its shelf on Home, with Undo', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await drag('Tidewatch', overBin, says('Delete'));
  expect(await screen.findByText('Deleted Tidewatch')).toBeTruthy();
  const saved = async () => {
    const after = await open();
    const game = (await after.games.list()).find((one) => one.id === id);
    await after.close();
    return Boolean(game);
  };
  expect(await saved()).toBe(false);
  await press('Undo');
  await screen.findByText('Tidewatch');
  expect(await saved()).toBe(true);
  await act(async () => app.unmount());
});

it('puts a box in More, turns off a tab, and has no bin for the journal', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setTabs(id, 'person');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await drag('Guides', overBin, says('Put in More'));
  expect(await screen.findByText('Guides is in More')).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Open Guides, None yet' })).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Open Guides/ })).toBeNull());

  await drag('Characters', overBin, says('Turn off'));
  expect(await screen.findByText('Characters is off. What was in it is kept')).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(screen.getAllByRole('tab', { name: 'Characters' }).length).toBeGreaterThan(0));
  await drag('Journal', overBin, () => expect(bin()).toHaveLength(0));
  await act(async () => app.unmount());
});

const withSteps = async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const steps = ['Ring the bell', 'Open the gate', 'Cross over'].map((text) => ({
    id: null,
    text,
    optional: false,
  }));
  await journal.entries.add({ ...blankEntry, gameId: id, kind: 'todo', text: 'Get in', steps });
  const todo = (await journal.entries.list(id)).find(({ parentId }) => !parentId)!;
  await journal.close();
  return { id, todo: todo.id };
};
const stepsOf = async (id: string) => {
  const journal = await open();
  const { steps } = (await journal.entries.find(id))!;
  await journal.close();
  return steps.map(({ text }) => text);
};

it('deletes a step in the journal, with Undo', async () => {
  const { id, todo } = await withSteps();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await drag('Open the gate', overBin, says('Delete'));
  expect(await screen.findByText('Deleted “Open the gate”')).toBeTruthy();
  expect(await stepsOf(todo)).toEqual(['Ring the bell', 'Cross over']);
  await press('Undo');
  expect(await screen.findByText('Open the gate')).toBeTruthy();
  await act(async () => app.unmount());
  expect(await stepsOf(todo)).toEqual(['Ring the bell', 'Open the gate', 'Cross over']);
});

it('deletes a step in the form, where Undo is on the page itself', async () => {
  const { id, todo } = await withSteps();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/read?entry=${todo}` });
  await press('Edit');
  await press('More for step 2');
  await press('Delete step');
  expect(await screen.findByText('Deleted “Open the gate”')).toBeTruthy();
  expect(screen.queryByDisplayValue('Open the gate')).toBeNull();
  await press('Undo deleting the step');
  expect(screen.getByLabelText('Step 2').props.value).toBe('Open the gate');
  await press('More for step 1');
  await press('Delete step');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/read`));
  expect(await stepsOf(todo)).toEqual(['Open the gate', 'Cross over']);
  await act(async () => app.unmount());
});

it('takes a pin off the map and keeps what it stands for', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const map = await journal.maps.add(gameId, 'Town', { data: 'QUJD', width: 400, height: 400 });
  const place = await journal.places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  await journal.maps.addPin(map, { x: 0.25, y: 0.25 }, { kind: 'place', id: place });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${map}` });
  await fireEvent((await screen.findByTestId('map')).parent!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 400 } },
  });
  const pin = () => screen.getByRole('button', { name: /^Mill/ });
  await screen.findByRole('button', { name: /^Mill/ });
  await fireEvent(pin(), 'touchStart', at(100, 100));
  await fireEvent(pin(), 'longPress');
  await fireEvent(pin(), 'touchMove', at(103, 100));
  expect(bin()).toHaveLength(0);
  await fireEvent(pin(), 'touchMove', at(150, 150));
  await fireEvent(pin(), 'touchMove', at(...overBin));
  says('Take off')();
  await fireEvent(pin(), 'touchEnd', at(...overBin));
  expect(await screen.findByText('Took the pin off the map')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Mill/ })).toBeNull());
  await press('Undo');
  expect(await screen.findByRole('button', { name: /^Mill/ })).toBeTruthy();
  await act(async () => app.unmount());
  const after = await open();
  expect(await after.places.list(gameId)).toHaveLength(1);
  expect(await after.maps.list(gameId)).toMatchObject([{ pins: [{ x: 0.25, y: 0.25 }] }]);
  await after.close();
});
