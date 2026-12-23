import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const resize = async (width: number, height: number) => {
  const size = { width, height, scale: 3, fontScale: 1 };
  await act(async () => Dimensions.set({ window: size, screen: size }));
};
const button = (name: string) => screen.findByRole('button', { name });

it('shows the library beside a game when open, and keeps the open tab through folding', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const first = await journal.games.add({ title: 'Tidewatch' });
  const second = await journal.games.add({ title: 'Glass Orchard' });
  await journal.close();

  await resize(951, 669);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${first.id}` });
  await fireEvent.press(await button("Glass Orchard, Haven't started"));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${second.id}`));
  expect((await button("Glass Orchard, Haven't started")).props.accessibilityState.selected).toBe(true);

  const places = () => screen.getByRole('tab', { name: 'Places' });
  await screen.findByRole('tab', { name: 'Places' });
  await fireEvent.press(places());
  await resize(466, 678);
  expect(screen.queryByRole('button', { name: "Tidewatch, Haven't started" })).toBeNull();
  expect(places().props.accessibilityState.selected).toBe(true);
  await resize(951, 669);
  expect(await button("Tidewatch, Haven't started")).toBeTruthy();
  expect(places().props.accessibilityState.selected).toBe(true);

  await fireEvent.press(await button('Hide the list of games'));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: "Tidewatch, Haven't started" })).toBeNull(),
  );
  await fireEvent.press(await button('Show the list of games'));
  expect(await button("Tidewatch, Haven't started")).toBeTruthy();
});
