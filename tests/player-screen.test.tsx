import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const press = async (name: string | RegExp, role: 'button' | 'radio' | 'tab' | 'switch' = 'button') => {
  const found = await screen.findAllByRole(role, { name });
  await fireEvent.press(found[0]);
};

/** A game that is being played, and as many finished ones as it says. */
async function start(finished: number) {
  const journal = await open();
  for (let index = 0; index < finished; index++) {
    const { id } = await journal.games.add({ title: `Done ${index}` });
    await journal.games.setStatus(id, { playState: 'playing' });
    await journal.games.setStatus(id, { playState: 'beaten' });
  }
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.close();
  return id;
}

async function turnOff() {
  const journal = await open();
  await journal.settings.set('player', 'off');
  await journal.close();
}

it('shows the level, and dresses the player with what is unlocked', async () => {
  await start(3);
  await renderRouter('./src/app', { initialUrl: '/player' });
  await screen.findByText('Level 3');
  await screen.findByText('3 more games to level 4');
  await screen.findByLabelText('First finish, earned. Finish a game');
  await screen.findByLabelText('Case closed, not earned yet. Solve 10 mysteries');

  await press('Change name and look');
  const knight = await screen.findByRole('radio', { name: 'Knight, comes with level 5' });
  expect(knight).toBeDisabled();
  await press('Wizard', 'radio');
  await press('Hat', 'radio');
  // Picking a hat takes the whole outfit off.
  await press('Beanie', 'radio');
  await press('Save');
  await screen.findByRole('button', { name: 'Change name and look' });
  const journal = await open();
  const { look, earned } = await journal.player.read();
  await journal.close();
  expect(look).toMatchObject({ outfit: 'none', hat: 'beanie' });
  expect(earned).toEqual(['firstFinish']);
});

it('says when a game brings a new level, and Undo takes it back', async () => {
  const id = await start(2);
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Status, Playing');
  await press('Beaten', 'radio');
  await screen.findByText('Level 3!');
  await screen.findByText('New: Wizard outfit, Wizard hat');
  await press('Undo');
  await screen.findByRole('button', { name: 'Status, Playing' });
  const journal = await open();
  const { played } = await journal.player.finished();
  await journal.close();
  expect(played).toBe(2);
});

it('goes away with one switch', async () => {
  await start(0);
  await renderRouter('./src/app', { initialUrl: '/look' });
  await press('Player, levels and badges', 'switch');
  await waitFor(() =>
    expect(screen.getByRole('switch', { name: 'Player, levels and badges' })).not.toBeChecked(),
  );
  const journal = await open();
  expect(await journal.settings.get('player')).toBe('off');
  await journal.close();
});

it('has no tab while it is off', async () => {
  await start(0);
  await turnOff();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findAllByText(/Tidewatch/);
  await screen.findByRole('tab', { name: 'Options' });
  expect(screen.queryByRole('tab', { name: 'Player' })).toBeNull();
});

it('says nothing about levels while it is off, and still counts', async () => {
  const id = await start(0);
  await turnOff();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Status, Playing');
  await press('Beaten', 'radio');
  await screen.findByText(/^Tidewatch: Beaten/);
  expect(screen.queryByText(/Level/)).toBeNull();
  const journal = await open();
  expect((await journal.player.finished()).played).toBe(1);
  await journal.close();
});
