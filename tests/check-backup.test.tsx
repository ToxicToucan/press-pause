import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockPick = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('@/state/files/auto-copies', () => ({ autoCopies: () => null }));
jest.mock('@/state/files/backup-files', () => ({
  hasSafetyCopy: () => false,
  dropOpened: () => undefined,
  shareLarge: null,
  pickBackupFile: () => mockPick(),
  safetyCopies: {},
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

const open = () => openJournal(openNodeDriver(path()), { ...fakeTools(), digest });

it('checks a file and changes nothing, and leads on to restoring only when asked', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  let journal = await open();
  const game = await journal.games.add({ title: 'Tidewatch' });
  mockPick.mockResolvedValue(await journal.backup.create());
  await journal.close();

  await renderRouter('./src/app', { initialUrl: '/backup' });
  await press('Check a backup file');
  expect(await screen.findByText('This backup is whole')).toBeTruthy();
  expect(screen.getByText('It matches your journal, down to the last letter.')).toBeTruthy();
  expect(screen.getByLabelText(/^Games: 1 in the backup, 1 on this/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'See what restoring would do' })).toBeNull();
  await press('Done');
  await waitFor(() => expect(screen.queryByText('This backup is whole')).toBeNull());
  await act(async () => screen.unmount());

  // A note more on the phone than in the file.
  journal = await open();
  await journal.sessions.add({
    id: 'later',
    gameId: game.id,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: 'Found a door',
    playedAt: '2026-01-01T20:00:00.000Z',
    minutes: null,
  });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/backup' });
  await press('Check a backup file');
  expect(await screen.findByLabelText(/^Stopping points: 0 in the backup, 1 on this/)).toBeTruthy();
  expect(screen.getByText(/isn’t the same any more/)).toBeTruthy();
  await press('See what restoring would do');
  expect(await screen.findByText('Restore this backup?')).toBeTruthy();
  await press('Cancel');
  await act(async () => screen.unmount());
  journal = await open();
  expect(await journal.sessions.list(game.id)).toHaveLength(1);
  await journal.close();
});

it('says so when a file is damaged', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  mockPick.mockResolvedValue((await journal.backup.create()).replace('Tidewatch', 'Tidewatcj'));
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/backup' });
  await press('Check a backup file');
  expect(await screen.findByText(/damaged/)).toBeTruthy();
  expect(screen.queryByText('This backup is whole')).toBeNull();
  await act(async () => screen.unmount());
});

it('has the page for the move and the one for answers in the owner’s copies', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/move' });
  expect(await screen.findByText(/\.copy$/)).toBeTruthy();
  expect(screen.getByText('5. Switch')).toBeTruthy();
  await act(async () => screen.unmount());

  await renderRouter('./src/app', { initialUrl: '/try-out' });
  const copy = await screen.findByRole('button', { name: 'Copy my answers' });
  expect(copy).toBeDisabled();
  await fireEvent.press(screen.getAllByRole('radio', { name: 'Doesn’t' })[0]);
  await fireEvent.changeText(await screen.findByLabelText('What happened? (optional)'), 'Nothing came');
  expect(screen.getByRole('button', { name: 'Copy my answers' })).toBeEnabled();
  await act(async () => screen.unmount());
  // The answers are still there the next time.
  await renderRouter('./src/app', { initialUrl: '/try-out' });
  expect((await screen.findByLabelText('What happened? (optional)')).props.value).toBe('Nothing came');
  await act(async () => screen.unmount());
});
