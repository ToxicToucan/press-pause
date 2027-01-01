/** The app is left open overnight, which is what a phone does. */

import { act, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, type AppStateStatus } from 'react-native';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
afterEach(() => jest.restoreAllMocks());

const evening = Date.UTC(2026, 4, 4, 20);

it('says yesterday the next morning, without anything being saved', async () => {
  const journal = await openJournal(openNodeDriver(path()), {
    ...fakeTools(),
    now: () => new Date(evening),
  });
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.sessions.add({
    id: 's',
    gameId: id,
    place: null,
    doing: null,
    accomplished: null,
    notes: 'Opened the red door',
    nextStep: null,
    nextTodoId: null,
    playedAt: new Date(evening).toISOString(),
    minutes: 30,
  });
  await journal.close();

  const real = Date.now();
  jest.useFakeTimers({
    now: evening,
    doNotFake: [
      'setTimeout',
      'setInterval',
      'setImmediate',
      'clearTimeout',
      'clearInterval',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'performance',
    ],
  });
  expect(Date.now()).not.toBe(real);
  const listen = jest.spyOn(AppState, 'addEventListener');
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findAllByText('Tidewatch');
  expect((await screen.findAllByText(/today/i)).length).toBeGreaterThan(0);

  jest.setSystemTime(evening + 12 * 3_600_000);
  await act(async () =>
    listen.mock.calls.forEach(([, listener]) => (listener as (to: AppStateStatus) => void)('active')),
  );
  expect(screen.queryAllByText(/today/i)).toEqual([]);
  expect(screen.getAllByText(/yesterday/i).length).toBeGreaterThan(0);
  await screen.unmount();
  jest.useRealTimers();
});
