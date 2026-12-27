import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { voicePacks } from '@/domain/voice-packs';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
  ]),
}));
const mockSizes = new Map<string, number>();
jest.mock('expo-file-system', () => {
  class Place {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }
    get exists() {
      return mockSizes.has(this.uri);
    }
    get size() {
      return mockSizes.get(this.uri) ?? null;
    }
    delete() {
      mockSizes.delete(this.uri);
    }
  }
  class File extends Place {}
  class Directory extends Place {}
  return { File, Directory, Paths: { cache: { uri: 'cache' }, document: { uri: 'document' } } };
});
jest.mock('@/state/voice-engine', () => ({
  canSpeak: true,
  openWords: jest.fn(),
  restVoice: jest.fn(async () => undefined),
  makeSound: jest.fn(async () => null),
}));
// As on an iPhone before iOS 18.
jest.mock('@/state/phonon', () => ({ phonon: null }));

it('keeps a voice the app no longer offers until another one is used, and then frees its room', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const kitten = `cache/voices/kitten-${voicePacks.kitten.sha256.slice(0, 8)}.onnx`;
  mockSizes.set(kitten, voicePacks.kitten.bytes);
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'kitten:bella');
  await journal.close();

  const first = await renderRouter('./src/app', { initialUrl: '/voice' });
  expect(await screen.findByText(/doesn't offer this one any more/)).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Bella, American woman' }).props.accessibilityState).toMatchObject({
    checked: true,
  });
  expect(screen.getByRole('button', { name: 'Download Kokoro, 114 MB' })).toBeTruthy();
  expect(screen.queryByText('Phonon')).toBeNull();

  // Trying another one costs nothing yet.
  await fireEvent.press(await screen.findByRole('radio', { name: /^Phone's choice/ }));
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Bella, American woman' }).props.accessibilityState).toMatchObject({
      checked: false,
    }),
  );
  expect(mockSizes.has(kitten)).toBe(true);
  await first.unmount();

  const second = await renderRouter('./src/app', { initialUrl: '/voice' });
  await waitFor(() => expect(mockSizes.has(kitten)).toBe(false));
  await waitFor(() => expect(screen.queryByText('Kitten Micro')).toBeNull());
  await second.unmount();
});
