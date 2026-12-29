import {
  describeWatch,
  programOf,
  usualRules,
  type PlayPhase,
  type PlayStatus,
  type WatchSettings,
} from '@/domain/sessions/play-watch';
import { sittingLength, toMinutes } from '@/domain/sessions/play-time';
import { followPlay, type PlayWatch } from '@/state/play-watch';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const start = Date.UTC(2026, 5, 1, 18);
const key = 'd:\\steamlibrary\\steamapps\\common\\hollow\\hollow.exe';

/** The Windows app, as the journal sees it. Minutes count from the start. */
function pretendPc(leftOver: { journalId: string; at: number } | null = null) {
  const pc = {
    minute: 0,
    settings: { isOn: true, starts: true, games: {} } as WatchSettings,
    held: [] as boolean[],
    tell: (() => undefined) as (status: PlayStatus) => void,
  };
  const watch: PlayWatch = {
    follow: (listener) => {
      pc.tell = listener;
      return () => undefined;
    },
    hold: async (isHeld) => {
      pc.held.push(isHeld);
      return start + pc.minute * 60_000;
    },
    settings: async () => pc.settings,
    save: async (settings) => void (pc.settings = settings),
    leftOver: async () => leftOver,
    play: async () => undefined,
    pick: async ({ journalId, name }) => {
      const games = { ...pc.settings.games, [key]: { name, isGame: true, rules: usualRules, journalId } };
      pc.settings = { ...pc.settings, games };
      return true;
    },
  };
  return { pc, watch };
}

let journal: Journal;
let said: { message: string; label: string; undo: () => Promise<unknown> }[];
let shown: string[];
let clock: number;
beforeEach(async () => {
  said = [];
  shown = [];
  clock = 0;
  journal = await openJournal(openNodeDriver(path()), {
    ...fakeTools(),
    now: () => new Date(start + clock * 60_000),
  });
  jest.spyOn(Date, 'now').mockImplementation(() => start + clock * 60_000);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await journal.close();
});

function begin(leftOver?: { journalId: string; at: number }) {
  const { pc, watch } = pretendPc(leftOver);
  const follower = followPlay(
    journal,
    watch,
    (message, undo, label) => said.push({ message, undo, label }),
    (id) => shown.push(id),
  );
  /** Everything heard so far is done. */
  const settle = async () => {
    for (let turn = 0; turn < 3; turn++) await follower.change((settings) => settings);
  };
  const minuteOf = (minute: number) => start + minute * 60_000;
  const hear = async (minute: number, phase: PlayPhase | null, more: Partial<PlayStatus> = {}) => {
    clock = pc.minute = minute;
    const choice = pc.settings.games[key];
    pc.tell({
      at: minuteOf(minute),
      game: phase && {
        key,
        name: 'Lantern Hollow',
        journalId: choice?.journalId ?? null,
        rules: usualRules,
        openedAt: start,
      },
      phase,
      quiet: 0,
      news: null,
      isMoving: false,
      closed: null,
      unknown: null,
      ...more,
    });
    await settle();
  };
  return { pc, follower, hear, settle, minuteOf };
}

const played = async (id: string) =>
  toMinutes(sittingLength(await journal.playTime.find(id), start + clock * 60_000));
const only = async () => {
  const games = await journal.games.list();
  expect(games).toHaveLength(1);
  return games[0];
};

it('times a game that is in the journal and leaves out the time nobody played', async () => {
  const { id } = await journal.games.add({ title: 'Lantern: Hollow' });
  const { follower, hear, minuteOf } = begin();
  await hear(0, { is: 'playing', since: minuteOf(0) });
  expect((await only()).playState).toBe('playing');
  await hear(10, { is: 'playing', since: minuteOf(0) });
  expect(await played(id)).toBe(10);

  // It says so a minute later, and that minute doesn't count.
  await hear(13, { is: 'paused', since: minuteOf(12), why: 'still' });
  expect(await played(id)).toBe(12);
  expect(said.at(-1)).toMatchObject({
    message: 'Paused Lantern: Hollow: nothing moved',
    label: 'I was playing',
  });
  await hear(20, { is: 'playing', since: minuteOf(20) });
  await hear(25, { is: 'playing', since: minuteOf(20) });
  expect(await played(id)).toBe(17);

  await said.at(-1)!.undo();
  expect(await played(id)).toBe(25);
  expect(follower.read().leftOut).toEqual([]);

  // Closing the game pauses the session and doesn't end it, as on the phone.
  await hear(30, null, { closed: { key, journalId: id, endedAt: minuteOf(30) } });
  clock = 60;
  expect(await played(id)).toBe(30);
  expect(await journal.playTime.openGames()).toEqual([id]);
});

it('adds a game that is new, once', async () => {
  const { pc, hear, minuteOf } = begin();
  await hear(0, { is: 'playing', since: minuteOf(0) });
  const { id, title, platform } = await only();
  expect({ title, platform }).toEqual({ title: 'Lantern Hollow', platform: 'PC' });
  expect(pc.settings.games[key]).toMatchObject({ journalId: id, isGame: true });
  await journal.games.edit(id, { ...(await only()), title: 'Another name' });
  await hear(1, null, { closed: { key, journalId: id, endedAt: minuteOf(1) } });
  await hear(2, { is: 'playing', since: minuteOf(2) });
  await only();

  // It was no game after all.
  await said[0].undo();
  expect(pc.settings.games[key].isGame).toBe(false);
});

it('brings up the page of the game once each time it opens, unless that is off', async () => {
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const { follower, hear, minuteOf } = begin();
  await hear(0, { is: 'playing', since: minuteOf(0) });
  await hear(2, { is: 'paused', since: minuteOf(1), why: 'still' });
  await hear(3, { is: 'playing', since: minuteOf(3) });
  expect(shown).toEqual([id]);
  await hear(4, null, { closed: { key, journalId: id, endedAt: minuteOf(4) } });
  await hear(5, { is: 'playing', since: minuteOf(5) });
  expect(shown).toEqual([id, id]);
  await hear(6, null, { closed: { key, journalId: id, endedAt: minuteOf(6) } });
  await follower.change((settings) => ({ ...settings, opens: false }));
  await hear(7, { is: 'playing', since: minuteOf(7) });
  expect(shown).toHaveLength(2);
});

it('knows the program of a game once it was played or picked, and not of one that is no game', async () => {
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const { follower } = begin();
  await follower.change((settings) => settings);
  expect(programOf(follower.read().settings!, id)).toBeNull();
  await follower.pick({ journalId: id, name: 'Lantern Hollow' });
  expect(programOf(follower.read().settings!, id)).toBe(key);
  await follower.notAGame(key);
  expect(programOf(follower.read().settings!, id)).toBeNull();
});

it('follows the buttons in the journal', async () => {
  const { pc, hear, settle, minuteOf } = begin();
  await hear(0, { is: 'playing', since: minuteOf(0) });
  const { id } = await only();
  clock = pc.minute = 5;
  await journal.playTime.pause(id);
  await settle();
  expect(pc.held).toEqual([true]);
  // Said before the button was pressed, and heard after it.
  await hear(4.9, { is: 'playing', since: minuteOf(0) });
  expect(await journal.playTime.running()).toBeNull();
  await hear(8, { is: 'held', since: minuteOf(5) });
  expect(await played(id)).toBe(5);

  await journal.playTime.start(id);
  await settle();
  expect(pc.held).toEqual([true, false]);
  await hear(10, { is: 'playing', since: minuteOf(8) });
  expect(await played(id)).toBe(7);

  await journal.playTime.end(id);
  await settle();
  expect(pc.held).toEqual([true, false, true]);
});

it('stops a timer that was on when the app was closed', async () => {
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.playTime.start(id);
  clock = 600;
  const { settle, minuteOf } = begin({ journalId: id, at: start + 7 * 60_000 });
  await settle();
  expect(await played(id)).toBe(7);
  expect(minuteOf(0)).toBe(start);
});

it('never asks whether someone still plays while it can see that', async () => {
  const { hear, minuteOf } = begin();
  for (let minute = 0; minute <= 8 * 60; minute += 20)
    await hear(minute, { is: 'playing', since: minuteOf(0) });
  const time = await journal.playTime.find((await only()).id);
  expect(time.plays[0].confirmedAt).not.toBeNull();
  expect(await journal.playTime.sittingMinutes((await only()).id)).toBe(8 * 60);
});

it('says what it is doing', () => {
  const game = { key, name: 'Hollow', journalId: null, rules: usualRules, openedAt: 0 };
  const status: PlayStatus = {
    at: 0,
    game,
    phase: { is: 'playing', since: 0 },
    quiet: 3,
    news: null,
    isMoving: false,
    closed: null,
    unknown: null,
  };
  expect(describeWatch(status)).toBe('Timing Hollow.');
  expect(describeWatch({ ...status, quiet: 20 })).toBe('Timing Hollow. It pauses in 40 s.');
  expect(describeWatch({ ...status, isMoving: true })).toBe(
    'Timing Hollow. The picture is moving, so it stays on.',
  );
  expect(describeWatch({ ...status, phase: { is: 'paused', since: 0, why: 'away' } })).toBe(
    'Hollow is paused, because you were in another window.',
  );
  expect(describeWatch({ ...status, game: null, phase: null })).toBe('No game is running.');
});
