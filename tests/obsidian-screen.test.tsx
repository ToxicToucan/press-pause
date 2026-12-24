import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { saveToVault, shareAsZip } from '@/state/obsidian-files';

import { useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('@/state/obsidian-files', () => ({
  canPickVault: true,
  saveToVault: jest.fn(),
  shareAsZip: jest.fn(),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

it('says what happened in the vault, and points to the ZIP when no folder came back', async () => {
  const save = jest.mocked(saveToVault);
  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await press('Export to Obsidian');

  save.mockResolvedValueOnce({ written: 9, kept: 1, copied: 2, games: 3, vault: 'Notes', isVault: true });
  await press('Choose your vault');
  expect(
    await screen.findByText(/^Done\. 3 games are in "Notes"\. 1 note you changed .* it\. 2 notes/),
  ).toBeTruthy();
  expect(save).toHaveBeenCalledTimes(1);

  save.mockResolvedValueOnce(null);
  await press('Choose your vault');
  await screen.findByRole('button', { name: 'Choose your vault' });
  expect(screen.queryByText(/^Done/)).toBeNull();
  expect(await screen.findByText(/^Nothing was saved\. .* Make a ZIP below/)).toBeTruthy();

  save.mockResolvedValueOnce({ written: 9, kept: 0, copied: 0, games: 1, vault: 'Docs', isVault: false });
  await press('Choose your vault');
  expect(await screen.findByText(/Obsidian hasn't used "Docs" as a vault yet/)).toBeTruthy();

  jest.mocked(shareAsZip).mockRejectedValueOnce(new Error('No room'));
  await press('Make a ZIP');
  expect(await screen.findByText(/^That didn't finish\. Your journal is fine\./)).toBeTruthy();
  await app.unmount();
});
