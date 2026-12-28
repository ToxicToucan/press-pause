import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const button = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

async function start() {
  const { collections, close } = await open();
  for (const name of ['Cozy', 'Short', 'With friends']) await collections.save(null, { name, gameIds: [] });
  await close();
  return renderRouter('./src/app', { initialUrl: '/collections' });
}
const saved = async () => {
  const journal = await open();
  const lists = await journal.collections.list();
  await journal.close();
  return lists.map(({ name, emoji }) => `${name} ${emoji}`);
};

it('puts collections in the order of the player', async () => {
  const app = await start();
  await button('Move With friends up');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Move Short down' })).toBeDisabled());
  expect(screen.getByRole('button', { name: 'Move Cozy up' })).toBeDisabled();
  expect(await saved()).toEqual(['Cozy null', 'With friends null', 'Short null']);
  await act(async () => app.unmount());
});

it('gives a collection an emoji, takes it back with Undo, and never picks one unasked', async () => {
  const app = await start();
  await button(/^Cozy/);
  await screen.findByText('Edit collection');
  await button('Save');
  expect(await screen.findByText('Saved Cozy')).toBeTruthy();
  expect(await saved()).toContain('Cozy null');

  await button(/^Cozy/);
  await fireEvent.press(await screen.findByRole('radio', { name: '☕' }));
  await button('Save');
  await waitFor(() => expect(screen.queryByText('Edit collection')).toBeNull());
  expect(await saved()).toContain('Cozy ☕');
  await button('Undo');
  await waitFor(() => expect(screen.queryByText('Undo')).toBeNull());
  expect(await saved()).toContain('Cozy null');
  await act(async () => app.unmount());
});

it('deletes one from the menu of a held line, and Undo keeps its place', async () => {
  const app = await start();
  await button('Move With friends up');
  await screen.findByRole('button', { name: 'Move Short down', disabled: true });
  await fireEvent(await screen.findByRole('button', { name: /^With friends/ }), 'longPress');
  await button('Delete');
  expect(await screen.findByText('Deleted With friends. Its games are still in your library')).toBeTruthy();
  expect(await saved()).toEqual(['Cozy null', 'Short null']);
  await button('Undo');
  await screen.findByRole('button', { name: 'Move With friends up' });
  expect(await saved()).toEqual(['Cozy null', 'With friends null', 'Short null']);
  await act(async () => app.unmount());
});
