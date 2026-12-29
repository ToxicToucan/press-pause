import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp, role = 'button') =>
  fireEvent.press((await screen.findAllByRole(role as 'button', { name })).at(-1)!);
const layouts = () => screen.getAllByRole('radio').map((one) => one.props.accessibilityLabel as string);

it('adds a game with a layout, with only Simple and Full in sight', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/add-game' });
  await fireEvent.changeText((await screen.findAllByLabelText('Game title')).at(-1)!, 'Tidewatch');
  await screen.findByRole('radio', { name: /^Full,/, checked: true });
  expect(layouts().some((name) => name?.startsWith('Simple,'))).toBe(true);
  expect(layouts().some((name) => name?.startsWith('Story,'))).toBe(false);
  await press('More layouts');
  await press(/^Story,/, 'radio');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await screen.findByRole('tab', { name: 'Characters' });
  expect(screen.queryByRole('tab', { name: 'Items' })).toBeNull();
  await act(async () => app.unmount());
});

it('changes the layout of a game, with Undo, and starts new games with it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('More for Tidewatch');
  await press('Look of this page');
  await press('Layout');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/layout`));
  await press('More layouts');
  await press(/^Story,/, 'radio');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await screen.findByRole('tab', { name: 'Characters' });
  await press('Undo');
  await waitFor(() => expect(screen.queryByRole('tab', { name: 'Characters' })).toBeNull());

  await press('More for Tidewatch');
  await press('Look of this page');
  await press('Layout');
  await press(/^Simple,/, 'radio');
  await press('More for Tidewatch');
  await press('Look of this page');
  await press('Layout');
  await press('Start new games this way', 'checkbox');
  await act(async () => app.unmount());
  const after = await open();
  expect(await after.settings.get('startingLayout')).toBe('simple');
  await after.close();
});

it('saves a changed page as a layout and deletes it again', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setTabs(id, 'item');
  await journal.close();
  const app = await renderRouter('./src/app', {
    initialUrl: `/game/${id}/layout`,
  });
  await press('Save my changes as a layout');
  await fireEvent.changeText(await screen.findByLabelText('Name of your layout'), 'full');
  await screen.findByText('There is one with that name already.');
  await fireEvent.changeText(screen.getByLabelText('Name of your layout'), 'Hunt');
  await press('Save the layout');
  await screen.findByRole('radio', { name: 'Hunt, Your own', checked: true });
  await screen.findByText(/^Hunt is one of your layouts now/);
  await press('Delete the Hunt layout');
  await waitFor(() => expect(screen.queryByRole('radio', { name: 'Hunt, Your own' })).toBeNull());
  await press('Undo');
  await screen.findByRole('radio', { name: 'Hunt, Your own' });
  await act(async () => app.unmount());
});
