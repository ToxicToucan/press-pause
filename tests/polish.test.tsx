import { renderRouter, screen } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

it('leaves out of a row what its page says already, and keeps the rest', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: placeId } = await journal.places
    .add(gameId, { name: 'Mill', parentId: null, notes: null })
    .then((id) => ({ id }));
  const find = { ...blankEntry, gameId, kind: 'discovery', placeId } as const;
  await journal.entries.add({ ...find, text: '# Brass gear\n\nStill warm', discoveryType: 'item' });
  await journal.entries.add({ ...find, text: 'Rusty key', discoveryType: 'keyItem' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=item` });
  await screen.findByRole('button', { name: /^Brass gear\sStill warm\. Mill/ });
  screen.getByRole('button', { name: /^Rusty key\. Key item · Mill/ });
  app.unmount();

  await renderRouter('./src/app', { initialUrl: `/game/${gameId}/place/${placeId}` });
  await screen.findByRole('button', { name: /^Brass gear\sStill warm\. Item/ });
  expect(screen.queryByRole('button', { name: /Item · Mill/ })).toBeNull();
});
