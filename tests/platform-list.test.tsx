import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { boxKindOf } from '@/domain/shelves/box-kinds';
import {
  findPlatforms,
  isSamePlatform,
  platformGroups,
  platformsOn,
  shortPlatform,
} from '@/domain/games/platform';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const all = Object.values(platformGroups).flat();

it('lists only platforms that have a box, each once', () => {
  expect(all.filter((name) => boxKindOf(name, null) === 'everyday')).toEqual([]);
  expect(new Set(all.map((name) => shortPlatform(name).toLowerCase())).size).toBe(all.length);
});

it('finds a platform by any of its names, the closest first', () => {
  expect(findPlatforms('ps2')[0]).toBe('PlayStation 2');
  expect(findPlatforms('playstation')[0]).toBe('PlayStation');
  expect(findPlatforms('Mega Drive')).toEqual(['Sega Genesis', 'Sega Mega Drive']);
  expect(findPlatforms('switch')).toEqual(['Nintendo Switch', 'Nintendo Switch 2']);
  expect(findPlatforms('amig', ['Amiga'])).toEqual(['Amiga']);
  expect(findPlatforms(' ')).toEqual([]);
});

it('shows each of the player\u2019s own once, most used first', () => {
  const on = (...names: (string | null)[]) => names.map((platform) => ({ platform }));
  expect(platformsOn(on('Amiga', 'PS2', null, 'PlayStation 2', ''), 5)).toEqual(['PlayStation 2', 'Amiga']);
  expect(isSamePlatform('PC (Microsoft Windows)', 'PC')).toBe(true);
});

it('picks a platform from the list, takes one that is not on it, and clears it', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const [{ id: copy }] = await journal.games.listCopies(id);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/copy?copy=${copy}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Platform, none yet' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'PlayStation 2' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Platform, PlayStation 2' }));
  await screen.findByRole('radio', { name: 'PlayStation 2', checked: true });
  await fireEvent.press(screen.getByRole('button', { name: 'No platform' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Platform, none yet' }));
  await fireEvent.changeText(await screen.findByLabelText('Find or type a platform'), 'Amiga');
  await fireEvent.press(await screen.findByRole('radio', { name: 'Use "Amiga"' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());
  const after = await openJournal(openNodeDriver(path()), fakeTools('after'));
  expect((await after.games.find(id))!.platform).toBe('Amiga');
  await after.close();
});
