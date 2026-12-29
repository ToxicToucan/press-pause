import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

async function show(page = '') {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const id = await addSampleGame(journal);
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}${page}` });
}
/** Which of these texts comes first, second and so on. */
const inOrder = (...texts: string[]) => {
  const page = JSON.stringify(screen.toJSON());
  const places = texts.map((text) => page.indexOf(`"${text}"`));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
};

it('says what a discovery needs, and leaves its clues inside', async () => {
  await show('?tab=mystery');
  expect(await screen.findByText('Ready to try. Needs: Bronze door handle')).toBeTruthy();
  expect(screen.getByText(/3 clues/)).toBeTruthy();
  expect(screen.queryByText(/^Theory: /)).toBeNull();
});

it('keeps rare lists behind a button, and in view after the last one is taken off', async () => {
  await show();
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Status/ }));
  await screen.findByRole('checkbox', { name: 'Up next' });
  expect(screen.queryByRole('checkbox', { name: 'Want to buy' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'More lists' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Want to buy' }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Want to buy', checked: true }));
  expect(await screen.findByRole('checkbox', { name: 'Want to buy', checked: false })).toBeTruthy();
});

it('shows collections beside the common lists as soon as there is one', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.collections.save(null, { name: 'Cozy', gameIds: [] });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Status/ }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Cozy', checked: false }));
  // In one, the rarer lists still wait behind their button.
  expect(await screen.findByRole('checkbox', { name: 'Cozy', checked: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'More lists' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Want to buy' })).toBeNull();
});

it('puts the map above the places', async () => {
  await show('?tab=place');
  await screen.findByText('+ Place');
  inOrder('Maps', '+ Place', 'Come back to');
});

it('puts the board below the characters, and leaves out the search for a few', async () => {
  await show('?tab=person');
  await screen.findByText('Board');
  inOrder('+ Character or group', 'Board');
  expect(screen.queryByLabelText('Find by any name')).toBeNull();
});
