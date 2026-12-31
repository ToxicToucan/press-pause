import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
let mockEdge: 'trailing' | null = 'trailing';
let mockChange: (event: { nativeEvent: { end: number } }) => void;
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-status-bar', () => ({
  ...jest.requireActual('expo-status-bar'),
  useVerticalBarEdgeIOS: () => mockEdge,
}));
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) =>
    name === 'ClockStrip' ? {} : jest.requireActual('expo').requireOptionalNativeModule(name),
  requireNativeView: () => (props: { onChange: typeof mockChange }) => {
    mockChange = props.onChange;
    return null;
  },
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

/** The first offset from the top around a tab. */
function topOf(name: string): number | undefined {
  let node = screen.getAllByRole('tab', { name }).at(-1)!.parent;
  while (node) {
    const { top } = StyleSheet.flatten(node.props.style) ?? {};
    if (typeof top === 'number' && top > 100) return top;
    node = node.parent;
  }
}

it('moves the tabs down with the clock when a live activity needs room, and back', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
  expect(topOf('Notes')).toBe(176);
  await act(async () => mockChange({ nativeEvent: { end: 264.3 } }));
  expect(topOf('Notes')).toBe(267);
  // The same tab is still open.
  expect(screen.getByRole('tab', { name: 'Notes' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
  await act(async () => mockChange({ nativeEvent: { end: 174 } }));
  expect(topOf('Notes')).toBe(176);
});

it('opens the last game from the strip, and Back returns to Home', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Ashfall Rally' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('tab', { name: 'Options' });
  // Nothing was opened yet.
  expect(screen.queryByRole('button', { name: /^Last game/ })).toBeNull();
  await act(async () => router.push(`/game/${id}`));
  await fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Last game, Tidewatch' }));
  expect(screen.getByRole('tab', { name: 'Notes' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await screen.findByRole('button', { name: 'Last game, Tidewatch' });

  // Home has nothing to go back to. The other two tabs go to Home.
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  for (const name of ['Quick add', 'Options']) {
    await fireEvent.press(screen.getByRole('tab', { name }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
    expect(screen.getByRole('tab', { name: 'Home' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  }

  // Notepad mode has Back in the same spot.
  await fireEvent.press(screen.getByRole('button', { name: 'View' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Notepad mode' }));
  await screen.findByRole('button', { name: 'App mode' });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await screen.findByRole('tab', { name: 'Home' });

  // It is still known after the app closes.
  const later = await openJournal(openNodeDriver(path()), fakeTools());
  expect(await later.settings.get('lastGame')).toBe(id);
  await later.close();
});

it('has one Back on a game that was opened from its box, in the strip and nowhere else', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}?from=box` });
  await screen.findByRole('tab', { name: 'Notes' });
  expect(screen.getAllByRole('button', { name: 'Back' })).toHaveLength(1);
  // Without the strip it is on the picture on top, as on any game's page.
  mockEdge = null;
  await act(async () => router.setParams({ tab: 'item' }));
  expect(screen.getAllByRole('button', { name: 'Back' })).toHaveLength(1);
  mockEdge = 'trailing';
});

it('puts Back in the strip while something is open on a main tab, and closes only that', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { favorite: true });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/' });
  const back = () => screen.queryAllByRole('button', { name: /^(Back|Put back)$/ });
  const press = async () => fireEvent.press(back()[0]);
  const isOn = (name: string) => screen.getByRole('tab', { name }).props.accessibilityState.selected;
  await fireEvent.press(await screen.findByRole('tab', { name: 'Favorites' }));
  expect(back()).toHaveLength(1);

  // A box on another bookcase: first the box goes back, then the bookcase.
  await fireEvent.press((await screen.findAllByRole('button', { name: /^Tidewatch/ })).at(-1)!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Flip it to the back of the box' }));
  await screen.findByRole('button', { name: 'Open Tidewatch' });
  await press();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Tidewatch' })).toBeNull());
  expect(isOn('Favorites')).toBe(true);
  await press();
  expect(isOn('All games')).toBe(true);
  expect(back()).toHaveLength(0);

  // A box that fills the page of Options: first that, then Home.
  await fireEvent.press(screen.getByRole('tab', { name: 'Options' }));
  await fireEvent.press(
    await screen.findByRole('button', {
      name: 'Fill the screen with Settings',
    }),
  );
  await press();
  await screen.findByRole('button', { name: 'Fill the screen with Settings' });
  expect(isOn('Options')).toBe(true);
  await press();
  expect(isOn('Home')).toBe(true);
  expect(back()).toHaveLength(0);
});
