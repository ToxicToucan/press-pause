import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { openJournal } from '@/storage/journal';
import { themes } from '@/theme';
import { toCoverColors } from '@/theme/cover-colors';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const colorNow = (text: string) =>
  StyleSheet.flatten(screen.getAllByText(text).at(-1)!.props.style).color as string;
const colorOf = async (text: string) => {
  await screen.findAllByText(text);
  return colorNow(text);
};
const pick = async (name: string) => fireEvent.press((await screen.findAllByRole('radio', { name })).at(-1)!);

it('saves the colors of a photo with it, and reads damaged ones as none', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  expect(await journal.games.find(id)).toMatchObject({ coverColors: null, pageColors: null });
  await journal.games.setPhoto(id, 'cover', { data: 'QUJD', width: 3, height: 4 });
  const { cover } = (await journal.games.find(id))!;
  const colors = { base: { hue: 200, chroma: 0.1 }, accent: null };
  await journal.photos.saveColors(cover!.slice(6).split('@')[0], JSON.stringify(colors));
  expect(toCoverColors((await journal.games.find(id))!.coverColors)).toEqual(colors);
  await journal.games.setPhoto(id, 'cover', { data: 'QUJE', width: 3, height: 4 });
  expect((await journal.games.find(id))!.coverColors).toBeNull();
  for (const saved of [null, '', '{', '{}', '[]', '{"base":{"hue":"red"},"accent":null}']) {
    expect(toCoverColors(saved)).toBeNull();
  }
  await journal.close();
});

it("colors one game's page from its cover, over the setting, and can be undone", async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setPictures(id, { cover: 'castle.trees' });
  await journal.close();
  const plain = themes.beige.colors.text;

  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await colorOf('Tidewatch')).toBe(plain);
  await fireEvent((await screen.findAllByLabelText('Banner picture')).at(-1)!, 'longPress');
  await pick('Match cover');
  await screen.findAllByText('Tidewatch');
  await waitFor(() => expect(colorNow('Tidewatch')).not.toBe(plain));
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
  await screen.findAllByText('Tidewatch');
  await waitFor(() => expect(colorNow('Tidewatch')).toBe(plain));
  await screen.unmount();

  // For every game, except one that says otherwise.
  await renderRouter('./src/app', { initialUrl: '/colors' });
  const match = await screen.findByRole('switch', { name: 'Match cover' });
  await fireEvent.press(match);
  await waitFor(() => expect(match).toBeChecked());
  await screen.unmount();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/recap` });
  await screen.findAllByText('Recap');
  await waitFor(() => expect(colorNow('Recap')).not.toBe(plain));
  await screen.unmount();
  const last = await open();
  await last.games.setPageColors(id, 'theme');
  await last.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await colorOf('Tidewatch')).toBe(plain);
});
