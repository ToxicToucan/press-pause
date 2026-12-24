import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
let mockEdge: 'trailing' | null = 'trailing';
let mockChange: (event: { nativeEvent: { end: number } }) => void;
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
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
  await fireEvent.press(await screen.findByRole('tab', { name: 'Items' }));
  expect(topOf('Items')).toBe(176);
  await act(async () => mockChange({ nativeEvent: { end: 264.3 } }));
  expect(topOf('Items')).toBe(267);
  // The same tab is still open.
  expect(screen.getByRole('tab', { name: 'Items' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
  await act(async () => mockChange({ nativeEvent: { end: 174 } }));
  expect(topOf('Items')).toBe(176);
});

it('goes back and forth between Home and the last game from one spot', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Ashfall Rally' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('tab', { name: 'Options' });
  // Nothing was opened yet.
  expect(screen.queryByRole('button', { name: /^Last game/ })).toBeNull();
  await act(async () => router.push(`/game/${id}`));
  await fireEvent.press(await screen.findByRole('tab', { name: 'Items' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Last game, Tidewatch' }));
  expect(screen.getByRole('tab', { name: 'Items' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  await screen.findByRole('button', { name: 'Last game, Tidewatch' });

  // It is still known after the app closes.
  const later = await openJournal(openNodeDriver(path()), fakeTools());
  expect(await later.settings.get('lastGame')).toBe(id);
  await later.close();
});
