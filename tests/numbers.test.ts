import type { Game } from '@/domain/games/game';
import { addUp, yearsIn } from '@/domain/games/numbers';
import { anyGame, candidates, pickOne, reasonsFor } from '@/domain/games/pick';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());

const base = {
  title: 'A',
  archivedAt: null,
  playState: 'notStarted',
  wantsToBuy: false,
  wantsReplay: false,
  wantsToPlay: false,
  ownership: null,
  genre: null,
  platform: null,
  priority: null,
  queuePosition: null,
  playMinutes: 0,
  lastPlayedAt: null,
  finishedOn: null,
  createdAt: '2026-01-01T12:00:00.000Z',
} as unknown as Game;
const game = (id: string, change: Partial<Game> = {}): Game => ({ ...base, id, title: id, ...change });

it('adds up time by game, month and year, and keeps unknown apart from none', async () => {
  const journal = await open();
  const { id: one } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: two } = await journal.games.add({ title: 'Tidewatch' });
  const { id: gone } = await journal.games.add({ title: 'Deleted one' });
  const write = (gameId: string, playedAt: string, minutes: number | null) =>
    journal.sessions.add({
      id: playedAt + gameId,
      gameId,
      place: null,
      doing: null,
      nextStep: null,
      accomplished: null,
      notes: 'Played',
      playedAt,
      minutes,
    });
  await write(one, '2025-11-10T12:00:00.000Z', 90);
  await write(one, '2026-02-10T12:00:00.000Z', 30);
  await write(two, '2026-02-11T12:00:00.000Z', 45);
  await write(two, '2026-02-12T12:00:00.000Z', null);
  await write(gone, '2026-02-12T12:00:00.000Z', 600);
  await journal.games.setStatus(one, { finishedOn: '2025-12-01' });
  await journal.playthroughs.start(one, { kind: 'replay', name: null, keepLinks: false });
  await journal.games.setStatus(one, { finishedOn: '2026-02-10' });
  await journal.games.remove(gone);

  const [games, spent] = [await journal.games.list(), await journal.playTime.listSpent()];
  const finishes = await journal.playTime.listFinished();
  expect(finishes.map(({ day }) => day).sort()).toEqual(['2025-12-01', '2026-02-10']);
  expect(yearsIn(spent, [])).toEqual([2026, 2025]);
  const all = addUp(games, spent, finishes, null);
  expect(all).toMatchObject({ minutes: 165, undated: 0, unknown: 1 });
  expect(all.most.map(({ label, minutes }) => [label, minutes])).toEqual([
    ['Lantern Hollow', 120],
    ['Tidewatch', 45],
  ]);
  expect(all.when.map(({ label, minutes }) => [label, minutes])).toEqual([
    ['2026', 75],
    ['2025', 90],
  ]);
  const year = addUp(games, spent, finishes, 2026);
  expect(year.minutes).toBe(75);
  expect(year.when).toHaveLength(12);
  expect(year.when.map(({ minutes }) => minutes).filter(Boolean)).toEqual([75]);
  await journal.close();
});

it('counts a total without a day only toward everything', () => {
  const games = [game('a', { playMinutes: 100 }), game('b')];
  const finishes = [{ gameId: 'a', day: '2026-03-02' }];
  const spent = [{ gameId: 'a', at: '2026-03-01T12:00:00.000Z', minutes: 40 }];
  expect(addUp(games, spent, finishes, null)).toMatchObject({ minutes: 100, undated: 60 });
  const year = addUp(games, spent, finishes, 2026);
  expect(year).toMatchObject({ minutes: 40, undated: 0 });
  expect(year.finished.map(({ game: { id } }) => id)).toEqual(['a']);
  expect(addUp(games, spent, finishes, 2025).finished).toEqual([]);
});

it('picks only games that can be played and fit what was asked', () => {
  const games = [
    game('new', { genre: 'horror' }),
    game('to buy', { genre: 'horror', wantsToBuy: true }),
    game('sold', { ownership: 'formerlyOwned' }),
    game('archived', { archivedAt: '2026-01-02T00:00:00.000Z' }),
    game('playing', { playState: 'playing' }),
    game('beaten', { playState: 'beaten' }),
    game('again', { playState: 'beaten', wantsReplay: true }),
    game('waiting', { playState: 'onHold', platform: 'Switch' }),
  ];
  const ids = (rules = {}) => candidates(games, { ...anyGame, ...rules }).map(({ id }) => id);
  expect(ids()).toEqual(['new', 'again', 'waiting']);
  expect(ids({ genre: 'horror' })).toEqual(['new']);
  expect(ids({ source: 'onHold', platform: 'Switch' })).toEqual(['waiting']);
  expect(ids({ source: 'replay', genre: 'horror' })).toEqual([]);
});

it('gives priority a better chance and does not repeat itself', () => {
  const hat = [game('low'), game('high', { priority: 'high' })];
  const picks = [0, 0.2, 0.3, 0.6, 0.99].map((random) => pickOne(hat, random)?.id);
  expect(picks).toEqual(['low', 'low', 'high', 'high', 'high']);
  expect(pickOne(hat, 0, 'low')?.id).toBe('high');
  expect(pickOne([hat[0]], 0.5, 'low')?.id).toBe('low');
  expect(pickOne([], 0.5)).toBeNull();
  const now = new Date('2026-01-11T12:00:00.000Z');
  expect(reasonsFor(hat[1], now)).toEqual([
    "You added it 10 days ago and haven't started.",
    'High priority.',
  ]);
});
