import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));

/** Holds up an answer of the storage while it gives a promise. */
const slowDown = jest.fn<Promise<void> | undefined, [query: string]>();
beforeEach(() => {
  slowDown.mockReset();
  mockOpen.mockImplementation(async () => {
    const driver = openNodeDriver(path());
    const all: typeof driver.all = async (query, ...values) => {
      await slowDown(query.trim());
      return driver.all(query, ...values);
    };
    return { ...driver, all };
  });
});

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

it('keeps what is typed while the page is still being read again', async () => {
  const { id } = await seed();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
  await fireEvent.changeText(await screen.findByPlaceholderText('Write anything.'), 'Bring the lamp');
  await fireEvent.press(screen.getByRole('tab', { name: /^Journal/ }));
  // The answer comes only after the next letters.
  let answer = () => {};
  const isLate = new Promise<void>((done) => (answer = done));
  slowDown.mockImplementation((query) => (query.startsWith('SELECT notes') ? isLate : undefined));
  await fireEvent.press(screen.getByRole('tab', { name: 'Notes' }));
  await waitFor(() => expect(slowDown).toHaveBeenCalledWith(expect.stringMatching(/^SELECT notes/)));
  await fireEvent.changeText(screen.getByPlaceholderText('Write anything.'), 'Bring the lamp and rope');
  await act(async () => answer());
  expect(screen.getByPlaceholderText('Write anything.').props.value).toBe('Bring the lamp and rope');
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
