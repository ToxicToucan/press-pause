/** Play on a PC, on the page of a game. */
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { usualRules, type WatchSettings } from '@/domain/sessions/play-watch';
import { setFollower } from '@/state/pc-games';
import type { Follower } from '@/state/play-watch';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

const key = 'c:\\games\\tidewatch\\tide.exe';

/** The part of the watch that these buttons use. */
function pretendFollower(settings: WatchSettings) {
  let watched = { status: null, settings, leftOut: [] };
  const listeners = new Set<() => void>();
  const play = jest.fn(async (_key: string) => undefined);
  const pick = jest.fn(async ({ journalId, name }: { journalId: string; name: string }) => {
    const games = { [key]: { name, isGame: true, rules: usualRules, journalId } };
    watched = { ...watched, settings: { ...settings, games } };
    for (const listener of listeners) listener();
  });
  const follower = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    read: () => watched,
    play,
    pick,
  } as unknown as Follower;
  return { follower, play, pick };
}

afterEach(() => act(() => setFollower(null)));

it('turns Start session into Play once the program is picked, and says when it did not start', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const { follower, play, pick } = pretendFollower({ isOn: true, starts: false, games: {} });

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByRole('button', { name: /^Start session/ });
  // A phone has nothing of this.
  expect(screen.queryByText('On this PC')).toBeNull();

  await act(async () => setFollower(follower));
  await screen.findByRole('button', { name: /^Start session/ });
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Details/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Pick its program on this PC' }));
  expect(pick).toHaveBeenCalledWith({ journalId: id, name: 'Tidewatch' });
  await screen.findByText('tide.exe');
  await fireEvent.press(screen.getByRole('button', { name: 'Make Details smaller' }));

  play.mockRejectedValueOnce('gone');
  await fireEvent.press(screen.getByRole('button', { name: /^Play Tidewatch/ }));
  await screen.findByText(/^The game didn't start/);
  expect(await journal.playTime.openGames()).toEqual([]);

  // The timer waits for the player here, so Play is what starts the session.
  await fireEvent.press(screen.getByRole('button', { name: /^Play Tidewatch/ }));
  expect(play).toHaveBeenLastCalledWith(key);
  await waitFor(async () => expect(await journal.playTime.openGames()).toEqual([id]));
  await act(async () => app.unmount());
  await journal.close();
});
