import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { strToU8 } from 'fflate';

import { readWorkbook } from '@/domain/files/xlsx';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockPick = jest.fn();
const mockShare = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('@/state/files/spreadsheet-files', () => ({
  pickSpreadsheet: () => mockPick(),
  shareSpreadsheet: (...args: unknown[]) => mockShare(...args),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

it('exports, shows what an import would do, does it and undoes it', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await press(/^Other apps/);
  await press(/^Excel/);
  await press('Export to Excel');
  await waitFor(() => expect(mockShare).toHaveBeenCalled());
  const [name, bytes] = mockShare.mock.calls[0];
  expect(name).toMatch(/^games-\d{4}-\d\d-\d\d$/);
  expect(readWorkbook(bytes)[0].rows[1].cells[0]?.text).toBe('Lantern Hollow');

  mockPick.mockResolvedValueOnce(strToU8('Color\nred'));
  await press('Choose a spreadsheet');
  expect(await screen.findByText(/needs a column called Title/)).toBeTruthy();

  mockPick.mockResolvedValueOnce(
    strToU8('Title,Status,Stars,Mood\nLantern Hollow,Playing,4,calm\nTidewatch,Vibing,,calm'),
  );
  await press('Choose a spreadsheet');
  expect(await screen.findByText('Nothing has changed yet.')).toBeTruthy();
  expect(screen.getByText("Status: Haven't started → Playing")).toBeTruthy();
  expect(screen.getByText('Row 3, Tidewatch: Status says “Vibing”')).toBeTruthy();
  expect(screen.getByText('Columns the app has no place for: Mood.')).toBeTruthy();
  await press('Bring these games in');
  expect(await screen.findByText('Added 1 game and changed 1 game.')).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Added 1 game and changed 1 game.')).toBeNull());
  app.unmount();
  const after = await open('later');
  expect(await after.games.list()).toMatchObject([
    { title: 'Lantern Hollow', playState: 'notStarted', rating: null },
  ]);
  await after.close();
});

it('lets the player pick which games of a long list come in', async () => {
  await (await open()).close();
  const app = await renderRouter('./src/app', { initialUrl: '/spreadsheet' });
  const rows = Array.from({ length: 60 }, (_, at) => `Game ${at + 1},${at < 40 ? 0 : 5}`);
  mockPick.mockResolvedValueOnce(strToU8(['Title,Hours played', ...rows].join('\n')));
  await press('Choose a spreadsheet');
  expect(await screen.findByText('New games to bring in: 60 of 60')).toBeTruthy();
  expect(screen.queryByText('Game 21')).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'None' }));
  expect(screen.getByRole('button', { name: 'Bring these games in' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Played (20)' }));
  await fireEvent.changeText(screen.getByLabelText('Find a game in this list'), 'game 7');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Game 7' }));
  expect(screen.getByText('New games to bring in: 21 of 60')).toBeTruthy();
  await press('Bring these games in');
  expect(await screen.findByText('Added 21 games.')).toBeTruthy();
  app.unmount();
  const after = await open('later');
  const titles = (await after.games.list()).map(({ title }) => title);
  expect(titles).toHaveLength(21);
  expect(titles).toContain('Game 7');
  await after.close();
});
