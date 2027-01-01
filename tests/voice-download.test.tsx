import * as Speech from 'expo-speech';
import { AppState } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { voiceSpeeds } from '@/domain/listen/voice';
import { voicePacks } from '@/domain/listen/voice-packs';
import { toWav } from '@/domain/basics/wav';
import type { SqlValue } from '@/storage/database';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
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
    async move(to: File) {
      // As on the phone, where the file is in its place a moment later.
      await new Promise((resolve) => setTimeout(resolve, 5));
      mockDisk.set(to.uri, mockDisk.get(this.uri)!);
      mockDisk.delete(this.uri);
      this.uri = to.uri;
    }
    get parentDirectory() {
      return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/')));
    }
    async digest() {
      return mockDisk.get(this.uri)!.sha;
    }
    async write(sound: Uint8Array) {
      mockDisk.set(this.uri, { size: sound.length, sha: '' });
    }
    static downloadFileAsync = (...args: unknown[]) => mockDownload(...args);
  }
  // Not a kind of File, as on the phone.
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = new File(...parts).uri;
    }
    get exists() {
      return [...mockDisk.keys()].some((uri) => uri === this.uri || uri.startsWith(`${this.uri}/`));
    }
    delete() {
      for (const uri of mockDisk.keys())
        if (uri === this.uri || uri.startsWith(`${this.uri}/`)) mockDisk.delete(uri);
    }
    create() {}
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    list() {
      const inside = [...mockDisk.keys()].filter((uri) => uri.startsWith(`${this.uri}/`));
      const names = new Set(inside.map((uri) => uri.slice(this.uri.length + 1).split('/')[0]));
      return [...names].map((name) => new Directory(this.uri, name));
    }
  }
  return {
    File,
    Directory,
    Paths: { cache: { uri: 'cache' }, document: { uri: 'document' } },
  };
});

const mockInstall = jest.fn();
jest.mock('@/state/listen/phonon', () => ({
  phonon: {
    isInstalled: (folder: string) => mockDisk.has(folder),
    install: (...args: unknown[]) => mockInstall(...args),
  },
}));

const mockPrepare = jest.fn();
jest.mock('@/state/listen/kokoro-and-pocket', () => ({
  moreVoices: {
    // The phone keeps only what it made of Kokoro's models.
    isInstalled: (folder: string) => mockDisk.has(`${folder}/installed.json`),
    prepare: async (id: string, folder: string) => {
      await mockPrepare(id, folder);
      if (id !== 'kokoro') return;
      for (const uri of mockDisk.keys()) if (uri.startsWith(`${folder}/`)) mockDisk.delete(uri);
      mockDisk.set(`${folder}/installed.json`, { size: 1, sha: '' });
    },
  },
}));

jest.mock('@/state/listen/pokka', () => ({
  pokka: { prepare: (folder: string) => mockPrepare('pokka', folder), rest: jest.fn() },
}));

const mockMake = jest.fn();
jest.mock('@/state/listen/voice-engine', () => ({
  openWords: jest.fn(),
  restVoice: jest.fn(async () => undefined),
  makeSound: (...args: unknown[]) => mockMake(...args),
}));

type Status = { didJustFinish: boolean };
const mockPlayers: {
  play: jest.Mock;
  setPlaybackRate: jest.Mock;
  currentTime: number;
  size: number;
  finish: () => void;
}[] = [];
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: (source: { uri: string } | number) => {
    let listener: (status: Status) => void = () => undefined;
    const player = {
      play: jest.fn(),
      currentTime: 0,
      // A number is a sample that comes with the app.
      size: typeof source === 'number' ? 0 : mockDisk.get(source.uri)!.size,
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

type Options = {
  onProgress: (data: { bytesWritten: number }) => void;
  signal: AbortSignal;
};
let finishDownload: (sha: string) => void;
let progress: Options['onProgress'];
const speak = jest.mocked(Speech.speak);
const made = () => mockMake.mock.calls.map(([line]) => line.text);

beforeEach(() => {
  jest.clearAllMocks();
  mockPlayers.length = 0;
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  mockMake.mockImplementation(async () => ({
    wav: new Uint8Array(),
    seconds: 2,
    times: [],
  }));
  mockInstall.mockImplementation(async (download: string, folder: string) => {
    mockDisk.delete(download);
    mockDisk.set(folder, { size: 0, sha: '' });
  });
  mockPrepare.mockResolvedValue(undefined);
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
  return renderRouter('./src/app', {
    initialUrl: `/game/${id}/listen?play=yes`,
  });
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
  expect(await button('Kokoro, 168 MB')).toBeTruthy();
  expect(await button('Phonon, 96 MB')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
  expect(mockDownload).not.toHaveBeenCalled();

  // The first question stays small. The page with all voices has the others.
  expect(screen.queryByRole('button', { name: /^Pocket/ })).toBeNull();
  expect(await button('Hear the voices first')).toBeTruthy();
  await press('Not now');
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('Want a better voice?')).toBeNull();
  expect(await saved('voiceOffer')).toBe('done');
  await view.unmount();
});

it('says so when the download breaks, and never uses a damaged voice', async () => {
  const view = await openListen();
  await press('Phonon, 96 MB');
  await act(async () => progress({ bytesWritten: 47_871_547 }));
  expect(await screen.findByText('48 MB of 96 MB')).toBeTruthy();
  await act(async () => finishDownload('something else'));
  expect(await screen.findByText(/didn't finish/)).toBeTruthy();
  expect(mockDisk.size).toBe(0);
  expect(await saved('voice')).toBeNull();

  // Whole, but there is no room to unpack it.
  mockInstall.mockRejectedValueOnce(new Error('no room'));
  await press('Phonon, 96 MB');
  await act(async () => finishDownload(voicePacks.phonon.sha256));
  expect(await screen.findByText(/couldn't get it ready/)).toBeTruthy();
  expect(mockDisk.size).toBe(0);

  await press('Phonon, 96 MB');
  await press('Stop the download');
  expect(await button('Not now')).toBeTruthy();
  expect(screen.queryByText(/didn't finish/)).toBeNull();
  await view.unmount();
});

it('downloads, starts by itself with the new voice, and gets the next line ready early', async () => {
  const view = await openListen(['Light the lamp', 'Find ニックス']);
  let ready = () => undefined as void;
  mockInstall.mockImplementationOnce(async (download: string, folder: string) => {
    await new Promise<void>((resolve) => (ready = resolve));
    mockDisk.delete(download);
    mockDisk.set(folder, { size: 0, sha: '' });
  });
  await press('Phonon, 96 MB');
  await act(async () => finishDownload(voicePacks.phonon.sha256));
  expect(await screen.findByText(/^Getting it ready for this phone/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Stop the download' })).toBeNull();
  expect(mockInstall.mock.calls[0][2]).toEqual(voicePacks.phonon.voices.map(({ name }) => name));
  await act(async () => ready());
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  expect(await saved('voice')).toBe('phonon:zoey');
  expect(mockMake.mock.calls[0][0]).toMatchObject({
    packId: 'phonon',
    speaker: 'zoey',
  });
  expect(made()[0]).toBe('To do.');
  expect(speak).not.toHaveBeenCalled();

  // A new speed takes effect in the middle of the line, and nothing is made again.
  const before = mockMake.mock.calls.length;
  await fireEvent.press(await screen.findByRole('button', { name: /^Change the speed/ }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Speed, one and a half' }));
  expect(mockPlayers[0].setPlaybackRate).toHaveBeenLastCalledWith(1.5, 'high');
  await waitFor(async () => expect(await saved('voiceSpeed')).toBe('fast'));
  expect(mockMake).toHaveBeenCalledTimes(before);
  expect(mockPlayers).toHaveLength(1);

  // The phone's voice takes the line in another alphabet, at the same speed.
  await act(async () => mockPlayers[0].finish());
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
  expect(speak.mock.calls[0][0]).toBe('Find ニックス.');
  expect(speak.mock.calls[0][1]).toMatchObject({
    rate: voiceSpeeds.fast.phoneRate,
  });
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
  await press('Phonon, 96 MB');
  await act(async () => finishDownload(voicePacks.phonon.sha256));
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  expect(speak).not.toHaveBeenCalled();
  await view.unmount();
});

it('goes five seconds back and forward in the sound itself, and makes no line twice', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'phonon:zoey');
  await journal.settings.set('voiceOffer', 'done');
  await journal.close();
  const rate = 1000;
  // "To do." is 2 seconds, and the others are 8.
  mockMake.mockImplementation(async ({ text }: { text: string }) => {
    const seconds = text === 'To do.' ? 2 : 8;
    return { wav: toWav([new Float32Array(seconds * rate)], rate), seconds, times: [] };
  });
  const view = await openListen(['Light the lamp', 'Wake the ferryman']);
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  const player = () => mockPlayers.at(-1)!;
  const secondsLeft = () => (player().size - 44) / 2 / rate;
  await waitFor(() => expect(made()).toHaveLength(2));

  // From 1 second into the first line to 4 into the second one.
  player().currentTime = 1;
  await press('Forward 5 seconds');
  await waitFor(() => expect(mockPlayers).toHaveLength(2));
  expect(secondsLeft()).toBe(4);
  // That player starts at 0, and the line is at 4. One more second is 5, so back is where the line begins.
  player().currentTime = 1;
  await press('Back 5 seconds');
  await waitFor(() => expect(mockPlayers).toHaveLength(3));
  // And from there into the line before.
  player().currentTime = 4;
  await press('Back 5 seconds');
  await waitFor(() => expect(mockPlayers).toHaveLength(4));
  expect(secondsLeft()).toBe(1);

  // While paused it stays quiet, and goes on from where the taps went.
  await press('Pause');
  await press('Forward 5 seconds');
  await press('Forward 5 seconds');
  expect(mockPlayers).toHaveLength(4);
  await press('Go on');
  await waitFor(() => expect(mockPlayers).toHaveLength(5));
  // 10 seconds on from 1 second into the first line: 1 is left of that one, 8 are the second, 1 is in the third.
  expect(secondsLeft()).toBe(7);
  expect([...made()].sort()).toEqual([...new Set(made())].sort());

  // Past the last line it is finished.
  await press('Forward 5 seconds');
  await waitFor(() => expect(mockPlayers).toHaveLength(6));
  expect(secondsLeft()).toBe(2);
  await press('Forward 5 seconds');
  expect(await button('Play again')).toBeTruthy();
  await view.unmount();
  expect([...mockDisk.keys()].filter((name) => name.includes('line-'))).toEqual([]);
});

it('lights up the word that is said, and goes on from it after a pause', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'phonon:zoey');
  await journal.settings.set('voiceOffer', 'done');
  await journal.settings.set('listenSkip', '10');
  await journal.close();
  const rate = 1000;
  mockMake.mockImplementation(async ({ text }: { text: string }) => ({
    wav: toWav([new Float32Array(8 * rate)], rate),
    seconds: 8,
    times: text.split(' ').map((_, word) => ({ word, at: word })),
  }));
  const listen = jest.spyOn(AppState, 'addEventListener');
  // The first line is ready at once, and the second one takes a moment.
  const quick = mockMake.getMockImplementation()!;
  let ready = () => undefined as void;
  const wait = new Promise<void>((resolve) => (ready = resolve));
  mockMake.mockImplementation(async (line: { text: string }) => {
    if (line.text !== 'To do.') await wait;
    return quick(line);
  });
  const view = await openListen(['Pay $3.50 now']);
  await waitFor(() => expect(mockPlayers).toHaveLength(1));
  const now = () => screen.queryByTestId('word-now')?.props.children;
  mockPlayers[0].currentTime = 1.5;
  await act(async () => mockPlayers[0].finish());
  // The voice is still at the second word of the line before, and that says nothing about this one.
  await act(async () => jest.advanceTimersByTime(120));
  expect(now()).toBeUndefined();
  await act(async () => ready());
  await waitFor(() => expect(mockPlayers).toHaveLength(2));
  expect(made().at(-1)).toBe('Pay 3 dollars and 50 cents now.');
  await waitFor(() => expect(now()).toBe('Pay'));
  mockPlayers[1].currentTime = 3.5;
  // The page shows what was written, whatever is said for it.
  await waitFor(() => expect(now()).toBe('$3.50'));
  mockPlayers[1].currentTime = 6.2;
  await waitFor(() => expect(now()).toBe('now.'));

  await press('Pause');
  expect(now()).toBe('now.');
  // Leaving the app pauses it too, and that must not move the place.
  await act(async () => listen.mock.calls.forEach(([, changed]) => changed('background')));
  await act(async () => listen.mock.calls.forEach(([, changed]) => changed('active')));
  await press('Go on');
  await waitFor(() => expect(mockPlayers).toHaveLength(3));
  // Two of the eight seconds are left, and a moment so the word isn't cut.
  expect((mockPlayers[2].size - 44) / 2 / rate).toBeCloseTo(2.04);
  expect(await button('Back 10 seconds')).toBeTruthy();
  await view.unmount();
});

it('goes on with the phone’s voice when the downloaded one fails', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'phonon:easton');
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
    await choose('phonon:easton');
    const view = await openListen();
    await waitFor(() => expect(mockPlayers).toHaveLength(1));
    expect(list).not.toHaveBeenCalled();
    list.mockReset().mockResolvedValue([
      {
        identifier: 'a',
        name: 'Ada',
        language: 'en-US',
        quality: Speech.VoiceQuality.Default,
      },
    ]);
    await view.unmount();
  });

  it('opens the page for voices without waiting for the list', async () => {
    list.mockImplementationOnce(never);
    const view = await renderRouter('./src/app', { initialUrl: '/voice' });
    expect(await screen.findByText("Getting your phone's voices…")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Speed, double' })).toBeTruthy();
    await view.unmount();
  });

  it('lets the phone’s voice step in when a downloaded one takes too long', async () => {
    mockMake.mockImplementation(never);
    await choose('phonon:easton');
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
    list.mockReset().mockResolvedValue([
      {
        identifier: 'a',
        name: 'Ada',
        language: 'en-US',
        quality: Speech.VoiceQuality.Default,
      },
    ]);
    await view.unmount();
  });
});

it('switches, adds and removes voices in the settings', async () => {
  const view = await renderRouter('./src/app', { initialUrl: '/voice' });
  await press(/^American men/);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Easton, American man' }));
  await waitFor(() =>
    expect(mockMake.mock.calls.at(-1)?.[0]).toMatchObject({
      speaker: 'easton',
    }),
  );
  await press('Test the speed of Phonon');
  expect(
    await screen.findByText(
      /^Fast enough for this phone, up to 2×\. It starts after .+ for each second of speech\.$/,
    ),
  ).toBeTruthy();
  expect(made().at(-1)).toMatch(/^You found 17 of 20/);
  expect(screen.queryByText(/isn't on this phone/)).toBeNull();

  // Heard before it is downloaded.
  expect(screen.queryByRole('button', { name: 'Hear Emma' })).toBeNull();
  await press(/^British women/);
  await press('Hear Emma');
  await waitFor(() => expect(mockPlayers.at(-1)?.play).toHaveBeenCalled());
  expect(mockDownload).not.toHaveBeenCalled();

  mockDownload.mockImplementation(async (url: string, file: { uri: string }) => {
    const { bytes, sha256 } = voicePacks.kokoro.files!.find(
      ({ path }) => voicePacks.kokoro.url + path === url,
    )!;
    mockDisk.set(file.uri, { size: bytes, sha: sha256 });
  });
  await press('Download Kokoro, 168 MB');
  await waitFor(() =>
    expect(
      screen.getByRole('radio', { name: 'Heart, American woman' }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    }),
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Emma, British woman' }));
  await waitFor(() => expect(mockMake.mock.calls.at(-1)?.[0]).toMatchObject({ speaker: 'emma' }));
  await press('Remove Kokoro, frees 168 MB');
  expect(await button('Download Kokoro, 168 MB')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: /^Phone's choice/ }).props.accessibilityState).toMatchObject({
      checked: true,
    }),
  );
  expect(await saved('voice')).toBe('');
  expect([...mockDisk.keys()].filter((name) => name.includes('voices/'))).toEqual([
    expect.stringContaining('voices/phonon-'),
  ]);
  await view.unmount();
});

it('frees the room of voices from older versions when the app starts, and keeps the others', async () => {
  const phonon = [...mockDisk.keys()].filter((uri) => uri.includes('voices/phonon-'));
  expect(phonon).toHaveLength(1);
  for (const old of ['kitten-0a1b2c3d.onnx', 'kokoro-75635ea3.onnx', 'kokoro.part'])
    mockDisk.set(`cache/voices/${old}`, { size: 1, sha: '' });
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.settings.set('voice', 'kitten:bella');
  await journal.close();
  const view = await renderRouter('./src/app', { initialUrl: '/voice' });
  expect(await button('Download Kokoro, 168 MB')).toBeTruthy();
  expect([...mockDisk.keys()].filter((uri) => uri.includes('voices/'))).toEqual(phonon);
  // A voice that is gone leaves the phone's own.
  expect(await screen.findByRole('radio', { name: /^Phone's choice/ })).toBeTruthy();
  await view.unmount();
});

it('gets the voice that was tapped, and keeps the stars', async () => {
  mockDownload.mockImplementation(async (url: string, file: { uri: string }) => {
    const { bytes, sha256 } = voicePacks.pokka.files!.find(
      ({ path }) => voicePacks.pokka.url + path === url,
    )!;
    mockDisk.set(file.uri, { size: bytes, sha: sha256 });
  });
  const view = await renderRouter('./src/app', { initialUrl: '/voice' });
  // It has a star from the start, so it is on top.
  await fireEvent.press(await screen.findByRole('radio', { name: 'Reaper, British man. 158 MB download' }));
  const reaper = await screen.findByRole('radio', { name: 'Reaper, British man' });
  await waitFor(async () => expect(await saved('voice')).toBe('pokka:reaper'));
  await waitFor(() => expect(reaper.props.accessibilityState).toMatchObject({ checked: true }));

  await press(/^British men/);
  await press('Make Narrator a favorite');
  await waitFor(() =>
    expect(screen.getAllByRole('radio', { name: 'Narrator, British man' })).toHaveLength(2),
  );
  await press('Take Reaper out of the favorites');
  await waitFor(() => expect(screen.getAllByRole('radio', { name: 'Reaper, British man' })).toHaveLength(1));
  await press('Remove Pokka, frees 158 MB');
  await view.unmount();
});

describe('a voice of many files', () => {
  const { files = [], url: start } = voicePacks.pocket;
  const urls = () => mockDownload.mock.calls.map(([url]) => url as string);
  const onPhone = () => [...mockDisk.keys()].filter((name) => name.includes('voices/pocket'));
  /** The files arrive one after another, until the one that breaks. */
  const arrive = (breaksAt = Infinity) =>
    mockDownload.mockImplementation(async (url: string, file: { uri: string }) => {
      const at = files.findIndex(({ path }) => start + path === url);
      if (at === breaksAt) throw new Error('offline');
      mockDisk.set(file.uri, {
        size: files[at].bytes,
        sha: files[at].sha256,
      });
    });

  it('keeps what arrived when the connection breaks, and gets only the rest after that', async () => {
    arrive(3);
    const view = await renderRouter('./src/app', { initialUrl: '/voice' });
    await press('Download Pocket, 270 MB');
    expect(await screen.findByText(/didn't finish/)).toBeTruthy();
    expect(onPhone()).toHaveLength(3);
    expect(mockPrepare).not.toHaveBeenCalled();
    let there: unknown[] = [];
    mockPrepare.mockImplementationOnce(async () => void (there = onPhone()));

    mockDownload.mockClear();
    arrive();
    await press('Download Pocket, 270 MB');
    expect(await screen.findByRole('radio', { name: 'Caro, British woman' })).toBeTruthy();
    expect(urls()).toEqual(files.slice(3).map(({ path }) => start + path));
    expect(onPhone()).toHaveLength(files.length);
    expect(mockPrepare).toHaveBeenCalledWith('pocket', expect.stringMatching(/voices\/pocket-/));
    expect(there).toHaveLength(files.length);
    await waitFor(async () => expect(await saved('voice')).toBe('pocket:caro'));

    await press('Remove Pocket, frees 270 MB');
    expect(await button('Download Pocket, 270 MB')).toBeTruthy();
    expect(onPhone()).toEqual([]);
    await view.unmount();
  });

  it('leaves nothing behind when it can’t run here, or when it is stopped', async () => {
    arrive();
    mockPrepare.mockRejectedValueOnce(new Error('no memory'));
    const view = await renderRouter('./src/app', { initialUrl: '/voice' });
    await press('Download Pocket, 270 MB');
    expect(await screen.findByText(/couldn't get it ready.*The reason: no memory/)).toBeTruthy();
    expect(onPhone()).toEqual([]);

    let reached = 0;
    mockDownload.mockImplementation(
      (url: string, file: { uri: string }, { signal }: Options) =>
        new Promise<void>((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('stopped')));
          const { bytes, sha256: sha } = files[reached];
          if (reached++ === 2) return;
          mockDisk.set(file.uri, { size: bytes, sha });
          resolve();
        }),
    );
    await press('Download Pocket, 270 MB');
    await waitFor(() => expect(reached).toBe(3));
    await press('Stop getting Pocket');
    expect(await button('Download Pocket, 270 MB')).toBeTruthy();
    expect(onPhone()).toEqual([]);
    await view.unmount();
  });
});
