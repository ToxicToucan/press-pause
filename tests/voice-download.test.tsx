import * as Speech from 'expo-speech';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { voiceSpeeds } from '@/domain/voice';
import { voicePacks } from '@/domain/voice-packs';
import type { SqlValue } from '@/storage/database';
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
  pause: jest.fn(async () => undefined),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
  ]),
}));

// A small stand-in for the phone's files: a name, a size and a fingerprint.
const mockDisk = new Map<string, { size: number; sha: string }>();
const mockDownload = jest.fn();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    get size() {
      return mockDisk.get(this.uri)?.size ?? null;
    }
    delete() {
      mockDisk.delete(this.uri);
    }
    move(to: File) {
      mockDisk.set(to.uri, mockDisk.get(this.uri)!);
      mockDisk.delete(this.uri);
      this.uri = to.uri;
    }
    async digest() {
      return mockDisk.get(this.uri)!.sha;
    }
    async write() {
      mockDisk.set(this.uri, { size: 1, sha: '' });
    }
    static downloadFileAsync = (...args: unknown[]) => mockDownload(...args);
  }
  class Directory extends File {
    create() {}
  }
  return { File, Directory, Paths: { cache: { uri: 'cache' }, document: { uri: 'document' } } };
});

const mockMake = jest.fn();
jest.mock('@/state/voice-engine', () => ({
  canSpeak: true,
  openWords: jest.fn(),
  restVoice: jest.fn(async () => undefined),
  makeSound: (...args: unknown[]) => mockMake(...args),
}));

type Status = { didJustFinish: boolean };
const mockPlayers: { play: jest.Mock; setPlaybackRate: jest.Mock; finish: () => void }[] = [];
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: () => {
    let listener: (status: Status) => void = () => undefined;
    const player = {
      play: jest.fn(),
      pause: jest.fn(),
      setPlaybackRate: jest.fn(),
      remove: jest.fn(),
      addListener: (_: string, added: typeof listener) => (listener = added),
      finish: () => listener({ didJustFinish: true }),
    };
    mockPlayers.push(player);
    return player;
  },
}));

type Options = { onProgress: (data: { bytesWritten: number }) => void; signal: AbortSignal };
let finishDownload: (sha: string) => void;
let progress: Options['onProgress'];
const speak = jest.mocked(Speech.speak);
const made = () => mockMake.mock.calls.map(([line]) => line.text);

beforeEach(() => {
  jest.clearAllMocks();
  mockPlayers.length = 0;
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  mockMake.mockImplementation(async () => ({ wav: new Uint8Array(), seconds: 2 }));
  mockDownload.mockImplementation(
    (url: string, file: { uri: string }, { onProgress, signal }: Options) =>
      new Promise((resolve, reject) => {
        progress = onProgress;
        signal.addEventListener('abort', () => reject(new Error('stopped')));
        finishDownload = (sha) => {
          const pack = Object.values(voicePacks).find((other) => other.url === url)!;
          mockDisk.set(file.uri, { size: pack.bytes, sha });
          resolve(file);
        };
      }),
  );
});

const button = async (name: string | RegExp) => (await screen.findAllByRole('button', { name })).at(-1)!;
const press = async (name: string | RegExp) => fireEvent.press(await button(name));

async function openListen(todos = ['Light the lamp']) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  for (const text of todos) await journal.entries.add({ gameId: id, kind: 'todo', text });
  await journal.settings.set('listenMode', 'objectives');
  await journal.close();
  return renderRouter('./src/app', { initialUrl: `/game/${id}/listen?play=yes` });
}
const saved = async (key: 'voice' | 'voiceOffer' | 'voiceSpeed') => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const value = await journal.settings.get(key);
  await journal.close();
  return value;
};

// These run in order: a voice that was downloaded stays on the pretend phone.
it('asks first, and "Not now" plays the phone’s voice right away and never asks again', async () => {
  const view = await openListen();
  expect(await screen.findByText('Want a better voice?')).toBeTruthy();
  expect(await button('Kokoro, 114 MB')).toBeTruthy();
  expect(await button('Kitten Micro, 41 MB')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
  expect(mockDownload).not.toHaveBeenCalled();

  await press('Not now');
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('Want a better voice?')).toBeNull();
  expect(await saved('voiceOffer')).toBe('done');
  await view.unmount();
});

it('says so when the download breaks, and never uses a damaged voice', async () => {
  const view = await openListen();
  await press('Kitten Micro, 41 MB');
  await act(async () => progress({ bytesWritten: 20_692_934 }));
  expect(await screen.findByText('21 MB of 41 MB')).toBeTruthy();
  await act(async () => finishDownload('something else'));
  expect(await screen.findByText(/didn't finish/)).toBeTruthy();
  expect(mockDisk.size).toBe(0);
  expect(await saved('voice')).toBeNull();

  await press('Kitten Micro, 41 MB');
  await press('Stop the download');
  expect(await button('Not now')).toBeTruthy();
  expect(screen.queryByText(/didn't finish/)).toBeNull();
  await view.unmount();
});

it('downloads, starts by itself with the new voice, and gets the next line ready early', async () => {
  const view = await openListen(['Light the lamp', 'Find ニックス']);
  await press('Kitten Micro, 41 MB');
  await act(async () => finishDownload(voicePacks.kitten.sha256));
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  expect(await saved('voice')).toBe('kitten:bella');
  expect(mockMake.mock.calls[0][0]).toMatchObject({ packId: 'kitten', speaker: 'bella', speed: 1.2 });
  expect(made()[0]).toBe('To do.');
  expect(speak).not.toHaveBeenCalled();

  // A new speed takes effect in the middle of the line, and nothing is made again.
  const before = mockMake.mock.calls.length;
  await fireEvent.press(await screen.findByRole('radio', { name: 'Speed, one and a half' }));
  expect(mockPlayers[0].setPlaybackRate).toHaveBeenLastCalledWith(1.5, 'high');
  await waitFor(async () => expect(await saved('voiceSpeed')).toBe('fast'));
  expect(mockMake).toHaveBeenCalledTimes(before);
  expect(mockPlayers).toHaveLength(1);

  // The phone's voice takes the line in another alphabet, at the same speed.
  await act(async () => mockPlayers[0].finish());
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(speak.mock.calls[0][0]).toBe('Find ニックス.');
  expect(speak.mock.calls[0][1]).toMatchObject({ rate: voiceSpeeds.fast.phoneRate });
  await act(async () => (speak.mock.calls[0][1] as { onDone: () => void }).onDone());
  await waitFor(() => expect(mockPlayers).toHaveLength(2));
  expect(made().at(-1)).toBe('Light the lamp.');
  expect(mockPlayers[1].setPlaybackRate).toHaveBeenLastCalledWith(1.5, 'high');
  await act(async () => mockPlayers[1].finish());
  expect(await button('Play again')).toBeTruthy();
  await view.unmount();
});

it('starts with the new voice, not the old one, also when the settings are read slowly', async () => {
  mockDisk.clear();
  mockOpen.mockImplementation(async () => {
    const driver = openNodeDriver(path());
    return {
      ...driver,
      all: async (sql: string, params: SqlValue[]) => {
        await new Promise((resolve) => setTimeout(resolve, params.includes('sayAs') ? 60 : 2));
        return driver.all(sql, params);
      },
    };
  });
  const view = await openListen();
  await press('Kitten Micro, 41 MB');
  await act(async () => finishDownload(voicePacks.kitten.sha256));
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  expect(speak).not.toHaveBeenCalled();
  await view.unmount();
});

it('goes on with the phone’s voice when the downloaded one fails', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'kitten:hugo');
  await journal.settings.set('voiceOffer', 'done');
  await journal.close();
  mockMake.mockRejectedValue(new Error('no memory'));
  const view = await openListen();
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(speak.mock.calls[0][0]).toBe('To do.');
  await view.unmount();
});

describe('when iOS or a voice never answers', () => {
  const never = () => new Promise<never>(() => undefined);
  const list = jest.mocked(Speech.getAvailableVoicesAsync);
  const choose = async (voice: string) => {
    const journal = await openJournal(openNodeDriver(path()), fakeTools());
    await journal.settings.set('voice', voice);
    await journal.settings.set('voiceOffer', 'done');
    await journal.close();
  };
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.useFakeTimers({ advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('starts a downloaded voice without the list of the phone’s voices', async () => {
    list.mockImplementationOnce(never);
    await choose('kitten:hugo');
    const view = await openListen();
    await waitFor(() => expect(mockPlayers).toHaveLength(1));
    expect(list).not.toHaveBeenCalled();
    list
      .mockReset()
      .mockResolvedValue([
        { identifier: 'a', name: 'Ada', language: 'en-US', quality: Speech.VoiceQuality.Default },
      ]);
    await view.unmount();
  });

  it('lets the phone’s voice step in when a downloaded one takes too long', async () => {
    mockMake.mockImplementation(never);
    await choose('kitten:hugo');
    const view = await openListen();
    await waitFor(() => expect(mockMake).toHaveBeenCalled());
    await act(() => jest.advanceTimersByTimeAsync(29_000));
    expect(speak).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTimeAsync(3_000));
    expect(speak.mock.calls[0][0]).toBe('To do.');
    await view.unmount();
  });

  it('talks with the phone’s usual voice when the list is late', async () => {
    list.mockImplementation(never);
    await choose('');
    const view = await openListen();
    await waitFor(() => expect(list).toHaveBeenCalled());
    await act(() => jest.advanceTimersByTimeAsync(11_000));
    expect(speak).toHaveBeenCalledTimes(1);

    // Nothing is ever heard, so the page says so.
    await act(() => jest.advanceTimersByTimeAsync(70_000));
    expect(screen.getByText(/can't read aloud right now/)).toBeTruthy();
    list
      .mockReset()
      .mockResolvedValue([
        { identifier: 'a', name: 'Ada', language: 'en-US', quality: Speech.VoiceQuality.Default },
      ]);
    await view.unmount();
  });
});

it('switches, adds and removes voices in the settings', async () => {
  const view = await renderRouter('./src/app', { initialUrl: '/voice' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Hugo' }));
  await waitFor(() => expect(mockMake.mock.calls.at(-1)?.[0]).toMatchObject({ speaker: 'hugo', speed: 1 }));
  await press('Test the speed of Kitten Micro');
  expect(
    await screen.findByText(
      /^Fast enough for this phone, up to 2×\. It starts after .+ for each second of speech\.$/,
    ),
  ).toBeTruthy();
  expect(made().at(-1)).toMatch(/^You found 17 of 20/);
  expect(screen.queryByText(/isn't on this phone/)).toBeNull();

  await press('Download Kokoro, 114 MB');
  await act(async () => finishDownload(voicePacks.kokoro.sha256));
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Heart' }).props.accessibilityState).toMatchObject({
      checked: true,
    }),
  );
  await press('Remove Kokoro, frees 114 MB');
  expect(await button('Download Kokoro, 114 MB')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: /^Phone's choice/ }).props.accessibilityState).toMatchObject({
      checked: true,
    }),
  );
  expect(await saved('voice')).toBe('');
  expect([...mockDisk.keys()].filter((name) => name.endsWith('.onnx'))).toHaveLength(1);
  await view.unmount();
});
