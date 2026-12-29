import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { mostPasted, stepsFrom } from '@/domain/step-list';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockPaste = jest.fn(async () => '');
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-clipboard', () => ({ getStringAsync: () => mockPaste() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

it('reads a list however it is written, and leaves the words alone', () => {
  const text = [
    '- Red gem',
    '• Blue gem',
    '',
    '3. Green gem',
    '- [x] 4 keys',
    '[ ] Map',
    '☐ Oil',
    '  * 2.5 liters of water',
    '-5 gold',
    '10 coins',
  ].join('\r\n');
  expect(stepsFrom(text).map((step) => step.text)).toEqual([
    'Red gem',
    'Blue gem',
    'Green gem',
    '4 keys',
    'Map',
    'Oil',
    '2.5 liters of water',
    '-5 gold',
    '10 coins',
  ]);
  expect(stepsFrom(' \n - \n')).toEqual([]);
  expect(stepsFrom('')).toEqual([]);
  expect(stepsFrom('gem\n'.repeat(500))).toHaveLength(mostPasted);
});

it('pastes a list as steps after the ones that are there, and takes all of it back', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?kind=todo&shape=checklist` });
  const press = async (name: string) =>
    fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
  await fireEvent.changeText(await screen.findByLabelText('To-do text'), 'Find the gems');
  await press('Paste a list');
  await screen.findByText(/^Nothing to paste/);
  await fireEvent.changeText(await screen.findByLabelText('Step 1'), 'Ask Mara');
  mockPaste.mockResolvedValue('1. Red\n2. Blue\n');
  await press('Paste a list');
  await screen.findByText('Added 2 steps');
  await press('Undo pasting the list');
  await waitFor(() => expect(screen.queryByLabelText('Step 2')).toBeNull());
  expect(screen.getByLabelText('Step 1').props.value).toBe('Ask Mara');
  await press('Paste a list');
  expect((await screen.findByLabelText('Step 3')).props.value).toBe('Blue');
  await press('Save');
  const saved = async () => (await journal.entries.list(id)).find(({ parentId }) => !parentId);
  await waitFor(async () => expect(await saved()).toBeTruthy());
  expect((await saved())!.steps.map(({ text }) => text)).toEqual(['Ask Mara', 'Red', 'Blue']);
  await act(async () => app.unmount());
  await journal.close();
});
