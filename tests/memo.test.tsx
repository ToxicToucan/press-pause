import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState } from 'react-native';

import { dictate } from '@/state/dictation';
import { microphone } from '@/state/microphone';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-speech', () => ({ stop: jest.fn(async () => undefined) }));

type Send = (name: string, event?: object) => void;
/** A microphone that hears what the test says, and answers like an iPhone does. */
jest.mock('@/state/microphone', () => {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const send: Send = (name, event) => [...(listeners.get(name) ?? [])].forEach((listener) => listener(event));
  return {
    microphone: {
      send,
      addListener: (name: string, listener: (event: unknown) => void) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(listener);
        return { remove: () => listeners.get(name)!.delete(listener) };
      },
      requestMicrophonePermissionsAsync: jest.fn(async () => ({ granted: true })),
      supportsOnDeviceRecognition: jest.fn(() => true),
      getSupportedLocales: jest.fn(async () => ({ locales: ['en-US'], installedLocales: ['en-US'] })),
      setAudioSessionActiveIOS: jest.fn(),
      start: jest.fn(() => send('start')),
      // It ends a moment after it is told to, as on a phone.
      stop: jest.fn(() => void setTimeout(() => send('end'), 10)),
      abort: jest.fn(() => {
        send('error', { error: 'aborted' });
        send('end');
      }),
    },
  };
});
const mic = jest.mocked(microphone!);
const send = (microphone as unknown as { send: Send }).send;
const say = (transcript: string, isFinal = true) =>
  act(async () => send('result', { isFinal, results: [{ transcript }] }));

beforeEach(() => {
  jest.clearAllMocks();
  // The Undo bar still moving at the end of one test gets in the way of the next.
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const box = async (label: string) => (await screen.findAllByLabelText(label)).at(-1)!;
const listening = (times = 1) => waitFor(() => expect(mic.start).toHaveBeenCalledTimes(times));

/**
 * For checks that read the journal. `waitFor` starts the next one while the last is still reading, and two
 * at once upset every test after it.
 */
async function eventually(check: () => Promise<void>) {
  for (let left = 40; left > 0; left--) {
    const isDone = await check().then(
      () => true,
      () => false,
    );
    if (isDone) return;
    await act(async () => jest.advanceTimersByTimeAsync(50));
  }
  await check();
}

async function fill<T>(write: (journal: Journal) => Promise<T>): Promise<T> {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const result = await write(journal);
  await journal.close();
  return result;
}
const twoGames = (journal: Journal) =>
  Promise.all([journal.games.add({ title: 'Lantern Hollow' }), journal.games.add({ title: 'Tidewatch' })]);
const go = (initialUrl: string) => renderRouter('./src/app', { initialUrl });

const written = async (id: string) =>
  (await fill((journal) => journal.entries.list(id))).map(({ kind, discoveryType, text }) => [
    discoveryType ?? kind,
    text,
  ]);

it('asks which game, listens, and files it in the tab that is tapped after', async () => {
  const [{ id }] = await fill(twoGames);
  await go('/memo');
  await press(/^Lantern Hollow/);
  await listening();
  // On the phone only, always.
  expect(mic.start.mock.calls[0][0]).toMatchObject({ requiresOnDeviceRecognition: true });
  expect(mic.start.mock.calls[0][0]).not.toHaveProperty('recordingOptions');
  expect(mic.start.mock.calls[0][0].contextualStrings).toContain('Lantern Hollow');
  expect(screen.getByRole('button', { name: 'Mystery' })).toBeDisabled();

  await say('Who lit', false);
  await say('Who lit the lamp?');
  await say(' Nobody', false);
  expect((await box('What you said')).props.value).toBe('Who lit the lamp? Nobody');
  // The last words come after it is told to stop.
  mic.stop.mockImplementationOnce(() => {
    setTimeout(() => {
      send('result', { isFinal: true, results: [{ transcript: ' Nobody lives there.' }] });
      send('end');
    }, 20);
  });
  await press('Mystery');
  expect(await screen.findByText('Saved to Lantern Hollow, Mystery')).toBeTruthy();

  const [entry] = await fill((journal) => journal.entries.list(id));
  expect(entry).toMatchObject({
    kind: 'discovery',
    discoveryType: 'mystery',
    text: 'Who lit the lamp? Nobody lives there.',
    originalText: 'Who lit the lamp? Nobody lives there.',
  });
});

it('starts from the menu of a game, and saves a plain note without a kind', async () => {
  const [{ id }] = await fill(twoGames);
  await go('/');
  await fireEvent(await screen.findByRole('button', { name: /^Lantern Hollow/ }), 'accessibilityAction', {
    nativeEvent: { actionName: 'menu' },
  });
  await press('Voice memo for Lantern Hollow');
  await listening();
  await say('The bridge is out.');
  await press('Save note');
  await eventually(async () => expect(await written(id)).toEqual([['note', 'The bridge is out.']]));
});

it('keeps a memo that is closed without a kind, and can take it back', async () => {
  const [{ id }] = await fill(twoGames);
  const app = await go(`/game/${id}`);
  await press('Voice memo for Lantern Hollow');
  await listening();
  await say('Come back with rope', false);
  await press('Close');
  expect(await screen.findByText('Saved to Lantern Hollow, General')).toBeTruthy();
  expect(await written(id)).toEqual([['note', 'Come back with rope']]);
  await press('Undo');
  await eventually(async () => expect(await written(id)).toEqual([]));
  // Nothing said leaves nothing.
  await press('Voice memo for Lantern Hollow');
  await listening(2);
  await press('Close');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  expect(await written(id)).toEqual([]);
});

it('uses a short memo as the name, and asks for one after a long one', async () => {
  const [{ id }] = await fill(twoGames);
  await go(`/memo?game=${id}`);
  await listening();
  await say('A tall man by the well sells maps.');
  await press('Character');
  await listening(2);
  expect((await box('More about it')).props.value).toBe('A tall man by the well sells maps.');
  await say('Nyx.');
  await press('Change kind');
  expect((await box('What you said')).props.value).toBe('Nyx. A tall man by the well sells maps.');
  await fireEvent.changeText(await box('What you said'), 'Old mill.');
  await press('Place');
  expect((await box('Name')).props.value).toBe('Old mill');
  await press('Save');
  await eventually(async () =>
    expect(await fill((journal) => journal.places.list(id))).toMatchObject([{ name: 'Old mill' }]),
  );
  // The name was there already, so it didn't listen again.
  expect(mic.start).toHaveBeenCalledTimes(2);
});

it('starts listening at once from a shortcut while a game is on, and can go again', async () => {
  const [, { id }] = await fill(async (journal) => {
    const games = await twoGames(journal);
    await journal.playTime.start(games[1].id, { picked: [], added: [] });
    return games;
  });
  await go('/memo?kind=todo');
  await listening();
  expect(screen.getAllByText('Tidewatch').length).toBeGreaterThan(0);
  await say('Buy rope.');
  await press('Save and say another');
  await listening(2);
  expect((await box('What you said')).props.value).toBe('');
  await say('Ask the smith.');
  await press('Save');
  await eventually(async () => {
    const texts = (await fill((journal) => journal.entries.list(id))).map(({ kind, text }) => [kind, text]);
    expect(texts.sort()).toEqual([
      ['todo', 'Ask the smith.'],
      ['todo', 'Buy rope.'],
    ]);
  });
});

it('asks for the game when none is on, even when the shortcut names one that is gone', async () => {
  await fill(twoGames);
  await go('/memo?game=gone&kind=todo');
  expect(await screen.findByText('Which game?')).toBeTruthy();
  await press('No game yet');
  await listening();
  await say('Look up that song.');
  await press('Save');
  await eventually(async () =>
    expect(await fill((journal) => journal.inbox.list())).toMatchObject([{ text: 'Look up that song.' }]),
  );
});

it('gives a character a name and a description, and never makes a second one', async () => {
  const [{ id }] = await fill(twoGames);
  await go(`/memo?game=${id}&kind=person`);
  await listening();
  await say('Nyx.');
  expect((await box('Name')).props.value).toBe('Nyx');
  await press('Talk instead of typing: More about it');
  await listening(2);
  await say('Sells maps.');
  await press('Save and say another');
  await listening(3);
  expect(await fill((journal) => journal.people.list(id))).toMatchObject([
    { name: 'Nyx', description: 'Sells maps.' },
  ]);
  await say('nyx');
  await press('Save');
  expect(await screen.findByText('Nyx is already in Characters.')).toBeTruthy();
});

it('talks into any text box, where the cursor is, and typing takes over', async () => {
  const [{ id }] = await fill(twoGames);
  await go(`/game/${id}/write?kind=note`);
  const label = 'Note text';
  await fireEvent.changeText(await box(label), 'the gate');
  await fireEvent(await box(label), 'selectionChange', { nativeEvent: { selection: { start: 4, end: 4 } } });
  await press(`Talk instead of typing: ${label}`);
  await listening();
  await say('old');
  expect((await box(label)).props.value).toBe('the old gate');
  await fireEvent.changeText(await box(label), 'the old gates');
  expect(mic.abort).toHaveBeenCalled();
  await say('late words');
  expect((await box(label)).props.value).toBe('the old gates');
});

it('stops when the page clears the box, so nothing said before Save comes back', async () => {
  await go('/inbox');
  await press('Talk instead of typing: Note');
  await listening();
  await say('One thing');
  await press('Save');
  await waitFor(() => expect(mic.abort).toHaveBeenCalled());
  expect((await box('Note')).props.value).toBe('');
});

it('explains a microphone that is not allowed, and one that cannot work offline', async () => {
  await go('/inbox');
  mic.requestMicrophonePermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
  await press('Talk instead of typing: Note');
  expect(await screen.findByText(/can't use the microphone/)).toBeTruthy();
  mic.supportsOnDeviceRecognition.mockReturnValueOnce(false);
  await press('Talk instead of typing: Note');
  expect(await screen.findByText(/can't type up speech right now/)).toBeTruthy();
  // It never falls back to sending the sound to Apple.
  expect(mic.start).not.toHaveBeenCalled();
});

it('keeps the words when the app leaves the screen or a call comes in', async () => {
  const change = jest.spyOn(AppState, 'addEventListener');
  await go('/inbox');
  await press('Talk instead of typing: Note');
  await listening();
  await say('Half a thought', false);
  const leave = change.mock.calls.filter(([name]) => name === 'change').map(([, listener]) => listener);
  await act(async () => leave.forEach((listener) => listener('background')));
  expect(mic.stop).toHaveBeenCalled();
  expect((await box('Note')).props.value).toBe('Half a thought');

  await press('Talk instead of typing: Note');
  await listening(2);
  await act(async () => {
    send('error', { error: 'interrupted' });
    send('end');
  });
  expect(await screen.findByText(/Something else needed the microphone/)).toBeTruthy();
  expect((await box('Note')).props.value).toBe('Half a thought');
  change.mockClear();
});

it('has no microphone on numbers and links', async () => {
  const [{ id }] = await fill(twoGames);
  await go(`/game/${id}/link`);
  await box('Link');
  expect(screen.queryByRole('button', { name: 'Talk instead of typing: Link' })).toBeNull();
});

it('shows the link for a shortcut', async () => {
  await go('/voice-memos');
  expect(await screen.findByText(/:\/\/memo$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Code' }));
  expect(screen.getByText(/:\/\/memo\?kind=code$/)).toBeTruthy();
});

it('writes a note for a game, or for none yet, and finds a game for it later', async () => {
  const [{ id }] = await fill(async (journal) => {
    const games = await twoGames(journal);
    for (const game of games) await journal.games.setStatus(game.id, { playState: 'playing' });
    return games;
  });
  await go('/inbox');
  await fireEvent.changeText(await box('Note'), 'Password on the poster');
  await press('Save');
  expect(await screen.findByText('Saved to Quick add')).toBeTruthy();
  expect(await written(id)).toEqual([]);

  // Moving it says what it becomes.
  await press(/^Password on the poster/);
  await press('Move to a game');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Lantern Hollow' })).at(-1)!);
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'To-do' })).at(-1)!);
  await press('Move');
  await eventually(async () => expect(await written(id)).toEqual([['todo', 'Password on the poster']]));
  await press('Undo');
  expect(await screen.findByRole('button', { name: /^Password on the poster/ })).toBeTruthy();

  await fireEvent.changeText(await box('Note'), 'The mill lantern is warm');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Lantern Hollow' })).at(-1)!);
  await press('Save');
  expect(await screen.findByText('Saved to Lantern Hollow, General')).toBeTruthy();
  expect(await written(id)).toEqual([['note', 'The mill lantern is warm']]);
});

it('never turns the sound off under the next one that listens', async () => {
  const events = { onStart: jest.fn(), onWords: jest.fn(), onEnd: jest.fn() };
  const first = dictate(async () => [], events);
  await listening();
  jest.useFakeTimers();
  first.cancel();
  expect(mic.setAudioSessionActiveIOS).toHaveBeenCalledTimes(1);
  const second = dictate(async () => [], events);
  await jest.advanceTimersByTimeAsync(5_000);
  expect(mic.start).toHaveBeenCalledTimes(2);
  expect(mic.setAudioSessionActiveIOS).toHaveBeenCalledTimes(1);
  second.cancel();
  jest.useRealTimers();
});
