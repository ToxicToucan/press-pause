import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockShare = jest.fn(async (..._file: string[]) => true);
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('@/state/files/backup-files', () => ({
  dropOpened: () => undefined,
  hasSafetyCopy: () => false,
  safetyCopies: { staged: () => [] },
  shareFile: (...file: string[]) => mockShare(...file),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));

it('says when the last backup file was made, and only when one was', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.games.add({ title: 'Tidewatch' });

  let app = await renderRouter('./src/app', { initialUrl: '/backup' });
  await screen.findByText('None yet');
  mockShare.mockRejectedValueOnce(new Error('full'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save backup file' }));
  await screen.findByText(/^The backup file wasn't made/);
  expect(screen.getByText('None yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Save backup file' }));
  await screen.findByText('Today');
  // The file says so itself, so the journal still matches it.
  const { isSame } = await journal.backup.preview(mockShare.mock.lastCall![2]);
  expect(isSame).toBe(true);
  await act(async () => app.unmount());

  app = await renderRouter('./src/app', { initialUrl: '/more' });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Backup and restore, Last file made today' })).toBeTruthy(),
  );
  await act(async () => app.unmount());
  await journal.close();
});
