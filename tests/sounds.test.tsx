import { existsSync, statSync } from 'node:fs';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import { soundCounts, soundPicker, type SoundKind } from '@/domain/app/sounds';
import { loadSounds, playSound } from '@/state/sound-player';
import { soundFiles } from '@/state/sound-files';
import { hushSounds, play } from '@/state/sounds';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

jest.mock('@/state/sound-player', () => ({
  loadSounds: jest.fn(async () => undefined),
  playSound: jest.fn(),
}));

const kinds = Object.keys(soundCounts) as SoundKind[];
const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const played = jest.mocked(playSound);

jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
// Nothing has a size in tests, so everything that is asked for is at the bottom, as the trash bin is.
jest.mock('@/components/ui/rect', () => ({
  rectOf: (view: unknown) => (view ? { x: 200, y: 700, width: 84, height: 72 } : null),
}));
beforeEach(() => {
  jest.useFakeTimers();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  played.mockClear();
  // The clock stands still in tests, and the same sound rests a moment.
  jest.setSystemTime(Date.now() + 1000);
});

const open = () => openJournal(openNodeDriver(path()), fakeTools());
/** What was heard since the last time this was asked. */
const heard = () => {
  const names = kinds.flatMap((kind) => Array.from({ length: soundCounts[kind] }, () => kind));
  const list = played.mock.calls.map(([index]) => names[index]);
  played.mockClear();
  jest.setSystemTime(Date.now() + 1000);
  return list;
};

/** The switch is read from the journal, which takes a moment. */
const untilOn = async () => {
  await waitFor(() => {
    play('toss');
    expect(heard()).toEqual(['toss']);
  });
};

it('has every sound it names, each a small file', () => {
  for (const kind of kinds) {
    expect(soundFiles[kind]).toHaveLength(soundCounts[kind]);
    for (let one = 1; one <= soundCounts[kind]; one++) {
      // A page sounds like a box.
      const name = kind === 'page' ? 'open' : kind === 'away' ? 'shut' : kind;
      const file = `assets/sounds/${name}-${one}.wav`;
      expect(existsSync(file)).toBe(true);
      expect(statSync(file).size).toBeLessThan(60_000);
    }
  }
});

it('never plays the same recording twice in a row, and rests in between', () => {
  const pick = soundPicker();
  for (const kind of kinds) {
    let before: number | null = null;
    for (let turn = 0; turn < 40; turn++) {
      const next = pick(kind, turn * 1000);
      expect(next).not.toBeNull();
      expect(next).not.toBe(before);
      expect(next).toBeLessThan(soundCounts[kind]);
      before = next;
    }
  }
  expect(pick('tick', 100_000)).not.toBeNull();
  expect(pick('tick', 100_020)).toBeNull();
  expect(pick('toss', 100_020)).not.toBeNull();
  expect(pick('tick', 100_060)).not.toBeNull();
  // Many things can make room in a second.
  expect(pick('slide', 200_000)).not.toBeNull();
  expect(pick('slide', 200_060)).toBeNull();
});

it('plays until the switch in Look and feel is off, and never over Listen', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/look' });
  const theSwitch = () => screen.getAllByRole('switch', { name: 'Small sounds' }).at(-1)!;
  await waitFor(() => expect(theSwitch().props.accessibilityState.checked).toBe(true));
  expect(loadSounds).toHaveBeenCalledTimes(1);

  const goOn = hushSounds();
  play('tick');
  expect(played).not.toHaveBeenCalled();
  goOn();
  play('tick');
  expect(played).toHaveBeenCalledTimes(1);

  await fireEvent.press(theSwitch());
  await waitFor(() => expect(theSwitch().props.accessibilityState.checked).toBe(false));
  played.mockClear();
  play('toss');
  expect(played).not.toHaveBeenCalled();
  await act(async () => app.unmount());
});

it('sounds when a game is picked up, and says where it went', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('libraryView', 'list');
  await journal.settings.set('trashBin', 'on');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const at = (x: number, y: number) => ({
    nativeEvent: { pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }] },
  });
  await screen.findAllByText('Tidewatch');
  await untilOn();
  const game = screen.getAllByText('Tidewatch').at(-1)!;
  heard();
  await fireEvent(game, 'touchStart', at(60, 300));
  await fireEvent(game, 'longPress');
  expect(heard()).toEqual(['lift']);
  await fireEvent(game, 'touchMove', at(60, 340));
  await fireEvent(game, 'touchMove', at(240, 730));
  heard();
  await fireEvent(game, 'touchEnd', at(240, 730));
  expect(heard()).toEqual(['toss']);
  await screen.findByText('Deleted Tidewatch');
  await act(async () => app.unmount());
});

it('plays each sound of a case that can be picked, open and then shut, and keeps the last', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/look' });
  expect((await screen.findByRole('radio', { name: 'Soft' })).props.accessibilityState.checked).toBe(true);
  await untilOn();
  await fireEvent.press(screen.getByRole('radio', { name: 'Deep' }));
  expect(heard()).toEqual(['unlatchDeep']);
  await act(async () => void (await jest.advanceTimersByTimeAsync(1200)));
  expect(heard()).toEqual(['latchDeep']);
  expect(screen.getByRole('radio', { name: 'Deep' }).props.accessibilityState.checked).toBe(true);
  await act(async () => app.unmount());
  const journal = await open();
  expect(await journal.settings.get('caseSound')).toBe('deep');
  await journal.close();
});

it('sounds for a tick, a box that shuts and opens, and a saved note', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ ...blankEntry, gameId: id, kind: 'todo', text: 'Light the lamp' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const box = (await screen.findAllByRole('checkbox', { name: /Light the lamp/ })).at(-1)!;
  await untilOn();
  await fireEvent.press(box);
  expect(heard()).toEqual(['tick']);
  const press = async (name: string) =>
    fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
  await press('Minimize Details');
  expect(heard()).toEqual(['shut']);
  await press('Open Details');
  expect(heard()).toEqual(['open']);
  await act(async () => app.unmount());

  const notes = await renderRouter('./src/app', { initialUrl: '/inbox' });
  await fireEvent.changeText((await screen.findAllByLabelText('Note')).at(-1)!, 'A bell under the pier');
  heard();
  await press('Save');
  await screen.findByText(/^Saved to/);
  expect(heard()).toContain('file');
  await act(async () => notes.unmount());
});
