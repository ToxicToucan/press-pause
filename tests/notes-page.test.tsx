import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { act } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());

async function seed() {
  const journal = await open();
  const game = await journal.games.add({ title: 'Tidewatch' });
  const other = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  return { id: game.id, other: other.id };
}

it('keeps every letter of a page of notes, for one game only', async () => {
  const { id, other } = await seed();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
  await fireEvent.changeText(await screen.findByPlaceholderText('Write anything.'), 'Bring the l');
  await fireEvent.changeText(screen.getByPlaceholderText('Write anything.'), 'Bring the lamp\n\nto the pier');
  // Leaving at once and coming back finds all of it.
  await fireEvent.press(screen.getByRole('tab', { name: /^Journal/ }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Notes' }));
  await waitFor(() =>
    expect(screen.getByPlaceholderText('Write anything.').props.value).toBe('Bring the lamp\n\nto the pier'),
  );
  await screen.unmount();

  const journal = await open();
  expect(await journal.games.findNotes(other)).toBe('');
  expect(await journal.entries.list(id)).toEqual([]);
  expect((await journal.search.records()).find((record) => record.gameId === id)?.texts.join()).toContain(
    'lamp',
  );
  expect(await readableCopy(journal, id)).toContain('## Notes page\n\nBring the lamp');
  await journal.close();
});

it('fits the page of notes above the keyboard while writing', async () => {
  const listen = jest.spyOn(Keyboard, 'addListener');
  const { id } = await seed();
  await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=notes` });
  const box = () => screen.getByPlaceholderText('Write anything.');
  await screen.findByPlaceholderText('Write anything.');
  const height = () => StyleSheet.flatten(box().props.style).height;
  const tell = (name: string, screenY: number) =>
    act(async () => {
      for (const [event, told] of listen.mock.calls) {
        if (event === name)
          told({ endCoordinates: { screenX: 0, screenY, width: 400, height: 300 } } as never);
      }
    });
  await tell('keyboardDidShow', 370);
  // The keys were for something else.
  expect(height()).toBeUndefined();
  await fireEvent(box(), 'focus');
  await tell('keyboardDidShow', 370);
  expect(height()).toBeGreaterThan(150);
  expect(height()).toBeLessThan(370);
  await tell('keyboardDidHide', 678);
  expect(height()).toBeUndefined();
  listen.mockRestore();
});

it('opens games on their notes for people who want only those', async () => {
  const { id } = await seed();
  const journal = await open();
  await journal.settings.set('gameOpens', 'notes');
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await screen.findByPlaceholderText('Write anything.')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Notes' }).props.accessibilityState).toMatchObject({
    selected: true,
  });
});
