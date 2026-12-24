import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const press = async (name: string) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

it('moves a session by minutes, saves that, and can undo it', async () => {
  // Saved with the phone's own clock, because the page reads that too.
  const journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => new Date() });
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.playTime.start(id);
  await journal.playTime.moveSitting(id, 20);
  await journal.playTime.pause(id);
  const minutes = () => journal.playTime.sittingMinutes(id);

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('20 min played');
  await screen.findByLabelText('This session, minutes');
  await press('Add 5 min');
  await press('Take off 1 min');
  expect(screen.getByLabelText('This session, minutes').props.value).toBe('24');
  expect(screen.getByLabelText('Total, minutes').props.value).toBe('24');
  await press('Save');
  expect(await screen.findByRole('button', { name: '24 min played' })).toBeTruthy();
  expect(await minutes()).toBe(24);
  await press('Undo');
  expect(await screen.findByRole('button', { name: '20 min played' })).toBeTruthy();
  expect(await minutes()).toBe(20);
  await act(async () => app.unmount());
  await journal.close();
});
