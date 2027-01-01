import { layOut } from '@/components/pictures/friend-picture';
import { blankAchievement, type Achievement } from '@/domain/journal/achievement';
import {
  describeFriendPicture,
  friendPicture,
  partsWithSomething,
  toLeftOut,
  wrapText,
} from '@/domain/pictures/friend-picture';
import { fileName, type Game } from '@/domain/games/game';
import type { Run } from '@/domain/games/playthrough';
import { openJournal } from '@/storage/journal';
import { easyText, pixelText } from '@/theme';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

async function finishedGame(change: Partial<Game> = {}): Promise<Game> {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({
    title: 'Lantern Hollow',
    platform: 'Switch',
  });
  const game = await journal.games.find(id);
  await journal.close();
  return {
    ...game!,
    playState: 'beaten',
    story: 100,
    overall: 62.5,
    rating: { score: 90, as: 'stars' },
    review: 'The mayor did it',
    finishedOn: '2026-12-20',
    playMinutes: 1290,
    ...change,
  };
}

const earned = (id: string, change: Partial<Achievement> = {}): Achievement => ({
  ...blankAchievement,
  id,
  gameId: 'g',
  title: 'Unmasked the mayor',
  earnedOn: '2026-12-20',
  hidden: [],
  createdAt: '',
  updatedAt: '',
  ...change,
});

const makeRun = (change: Partial<Run>): Run => ({
  id: 'r1',
  gameId: 'g',
  kind: 'first',
  name: null,
  isCurrent: false,
  startedAt: '',
  playState: 'beaten',
  playMinutes: 1200,
  ...change,
});

const blank = { runs: [], achievements: [], leftOut: [], words: '' };

it('says how far a game is, and never what the player wrote about it', async () => {
  const game = await finishedGame();
  const achievements = [earned('a'), earned('b', { hidden: ['title'] }), earned('c', { earnedOn: null })];
  const text = describeFriendPicture(
    friendPicture({ ...blank, game, achievements, words: ' Play \n this! ' }),
  );
  expect(text).toBe(
    'Finished. Lantern Hollow. Switch. 4.5 stars. 21 h 30 min played. Finished Dec 20, 2026. 1 achievement. Story 100%. Overall 62.5%. Play this!',
  );
  expect(text).not.toMatch(/mayor/);
});

it('leaves out what the player turned off, what is hidden and what is unknown', async () => {
  const game = await finishedGame();
  const off = friendPicture({
    ...blank,
    game,
    leftOut: toLeftOut('time,stars,day,progress,cover,nonsense'),
  });
  expect(off).toMatchObject({
    minutes: null,
    rating: null,
    finishedOn: null,
    bars: [],
    hasCover: false,
  });
  expect(friendPicture({ ...blank, game: { ...game, hidesProgress: true } }).bars).toEqual([]);
  const empty = {
    ...game,
    story: null,
    overall: null,
    rating: null,
    finishedOn: null,
    playMinutes: 0,
  };
  expect(partsWithSomething({ game: empty, runs: [], achievements: [] })).toEqual(['cover']);
  // Zero is something the player said. Nothing is not.
  expect(friendPicture({ ...blank, game: { ...empty, story: 0 } }).bars).toEqual([
    { label: 'Story', percent: 0 },
  ]);
});

it('counts only the playthrough that is open, and keeps its own name off', async () => {
  const game = await finishedGame();
  const runs = [
    makeRun({}),
    makeRun({
      id: 'r2',
      kind: 'newGamePlus',
      name: 'Mayor ending',
      isCurrent: true,
      playMinutes: 90,
    }),
  ];
  expect(friendPicture({ ...blank, game, runs })).toMatchObject({
    about: ['Switch', 'New Game+'],
    minutes: 90,
  });
});

it('wraps text without losing any of it', () => {
  expect(wrapText('The Legend of the Lantern', 10)).toEqual(['The Legend', 'of the', 'Lantern']);
  expect(wrapText('Supercalifragilistic day', 8)).toEqual(['Supercal', 'ifragili', 'stic day']);
  expect(wrapText('夜の灯台', 4)).toEqual(['夜の', '灯台']);
  expect(wrapText('🏮🏮', 1)).toEqual(['🏮', '🏮']);
  expect(wrapText('  ', 5)).toEqual([]);
});

it.each([pixelText, easyText])('keeps everything inside the window, whatever is on it', async (text) => {
  const long = await finishedGame({
    title: 'The Extraordinarily Long Chronicle of the Lantern Keepers: Definitive Anniversary Edition',
    platform: 'A platform with quite a long name',
    playMinutes: 1234 * 60,
  });
  const picture = friendPicture({
    ...blank,
    game: long,
    achievements: Array.from({ length: 12 }, (_, index) => earned(String(index))),
    words: 'word '.repeat(28),
  });
  const wide = {
    uri: '',
    width: 1600,
    height: 900,
    crop: { x: 0.5, y: 0.5, zoom: 1 },
    fitting: null,
  };
  for (const photo of [null, wide, { ...wide, width: 300, height: 1200 }]) {
    const { facts, titled, words, barY, height, frame } = layOut(picture, photo, text);
    const last = facts.items.at(-1)!;
    const end =
      facts.x.at(-1)! + Math.max(last[0].length * facts.size * 0.64, last[1].length * text.letterWidth);
    expect(end).toBeLessThanOrEqual(327);
    expect(titled.lines.length).toBeLessThanOrEqual(4);
    // From top to bottom, with nothing on top of anything else.
    const order = [titled.y.at(-1)!, facts.y, ...barY, ...words.y, height - 32];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(facts.y).toBeGreaterThan(70 + frame!.height);
    expect(height - 32 - words.y.at(-1)!).toBeGreaterThanOrEqual(20);
  }
});

it('makes a name a file can have', () => {
  expect(fileName('Who: What / Where?')).toBe('Who What Where');
  expect(fileName('???')).toBe('Game');
  // A dot in front would hide the file.
  expect(fileName('.hack//Infection')).toBe('hack Infection');
  // Half an emoji can't be in a name.
  expect(fileName(`${'a'.repeat(59)}🎮 and more`)).toBe(`${'a'.repeat(59)}🎮`);
});
