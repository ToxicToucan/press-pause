import { formatDate } from '@/domain/basics/dates';
import { parseFinished, type Game } from '@/domain/games/game';
import {
  allMonths,
  averageStars,
  countBeaten,
  describeGameYear,
  describeMonths,
  describeYear,
  handChanges,
  lookBack,
  monthsWithGames,
  toYears,
  workedOutMonths,
  yearToLookBackOn,
  type PlayedData,
} from '@/domain/games/year';
import { openJournal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

async function openAt(first: string) {
  const clock = { now: new Date(`${first}T12:00:00`) };
  let count = 0;
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => clock.now,
    newId: () => `id-${++count}`,
    digest,
  });
  return {
    ...journal,
    goTo: (day: string) => {
      clock.now = new Date(`${day}T12:00:00`);
    },
    /** The months of every game, by title. */
    months: async () => {
      const data = await journal.years.read();
      return Object.fromEntries(
        (await journal.games.list()).map((game) => [game.title, allMonths(game, data)]),
      );
    },
  };
}

it('fills a year without the timer, from what a quick list says', async () => {
  const { games, entries, goTo, months } = await openAt('2026-03-02');
  const { id } = await games.add({ title: 'Tidewatch' });
  await games.setStatus(id, { playState: 'playing' });
  goTo('2026-05-10');
  await entries.add({ gameId: id, kind: 'note', text: 'The bell rings twice' });
  goTo('2026-07-20');
  await games.setStatus(id, { playState: 'onHold' });
  goTo('2026-08-01');
  await games.setStatus(id, { playState: 'beaten' });

  const waiting = await games.add({ title: 'One day' });
  await entries.add({ gameId: waiting.id, kind: 'note', text: 'Buy it on sale' });
  const old = await games.add({ title: 'Long ago' });
  await games.setStatus(old.id, { playState: 'beaten' });
  await entries.add({ gameId: old.id, kind: 'note', text: 'I loved this one' });
  const tried = await games.add({ title: 'Tried before' });
  await games.setStatus(tried.id, { playState: 'started' });
  goTo('2026-09-01');
  await games.setStatus(waiting.id, { playState: 'started' });
  // Putting a game on hold, or only adding it, isn't playing it.
  expect(await months()).toEqual({
    Tidewatch: ['2026-03', '2026-05', '2026-08'],
    'One day': ['2026-08', '2026-09'],
    'Long ago': [],
    'Tried before': [],
  });
});

it('lets the player correct a month, and playing again counts after that', async () => {
  const journal = await openAt('2026-03-02');
  const { games, years, playTime, goTo, months } = journal;
  const { id } = await games.add({ title: 'Tidewatch' });
  await games.setStatus(id, { playState: 'playing' });
  const pick = async (year: number, picked: number[], isUnsure = false) => {
    const game = (await games.find(id))!;
    const worked = workedOutMonths(game, await years.read(), year);
    return years.save({ gameId: id, year, months: handChanges(year, worked, { months: picked, isUnsure }) });
  };
  const before = await pick(2026, [1, 2]);
  expect(await months()).toEqual({ Tidewatch: ['2026-01', '2026-02'] });
  goTo('2026-03-20');
  await playTime.start(id);
  await playTime.end(id);
  expect(await months()).toEqual({ Tidewatch: ['2026-01', '2026-02', '2026-03'] });
  await years.undo(before);
  expect(await months()).toEqual({ Tidewatch: ['2026-03'] });
  await pick(2019, [], true);
  expect(await months()).toEqual({ Tidewatch: ['2019', '2026-03'] });
  await pick(2019, [6]);
  expect(await months()).toEqual({ Tidewatch: ['2019-06', '2026-03'] });

  // It comes along in a backup, and goes with its game.
  const file = await journal.backup.create();
  await pick(2019, []);
  await journal.backup.restore(file);
  expect(await months()).toEqual({ Tidewatch: ['2019-06', '2026-03'] });
  await games.remove(id);
  expect((await years.read()).byHand).toEqual([]);
  await journal.trash.erase('game', id);
  expect(await games.list()).toEqual([]);
});

it('takes a month or a year for a game that was beaten long ago, and undoes it', async () => {
  const { games, years, months } = await openAt('2026-03-02');
  const { id } = await games.add({ title: 'Glass Orchard' });
  const before = await years.save({ gameId: id, year: 2011, months: [], finishedOn: '2011-08' });
  expect(await games.find(id)).toMatchObject({ playState: 'beaten', finishedOn: '2011-08' });
  expect(await months()).toEqual({ 'Glass Orchard': ['2011-08'] });
  await years.undo(before);
  expect(await games.find(id)).toMatchObject({ playState: 'notStarted', finishedOn: null });
  expect(await games.listStateChanges()).toEqual([]);

  expect(['2011', '2011-8', '2011-08-03', ''].map(parseFinished)).toEqual([
    '2011',
    '2011-08',
    '2011-08-03',
    null,
  ]);
  expect(() => parseFinished('2011-13')).toThrow();
  expect(['2011', '2011-08', '2011-08-03'].map(formatDate)).toEqual([
    '2011',
    'August 2011',
    'August 3, 2011',
  ]);
});

const game = (title: string, change: Partial<Game> = {}) =>
  ({
    id: title,
    title,
    rating: null,
    favorite: false,
    hidesProgress: false,
    kind: 'game',
    playState: 'playing',
    createdAt: '2020-01-01T12:00:00.000Z',
    ...change,
  }) as Game;
const nothing: PlayedData = { marks: [], changes: [], finishes: [], byHand: [] };
const inMonths = (gameId: string, ...months: string[]) =>
  months.map((month) => ({ gameId, month, isIn: true, at: '2026-12-01T12:00:00.000Z' }));

it('says what a year was like, without what is hidden', () => {
  const games = [
    game('Ember', { rating: { score: 100, as: 'stars' }, playState: 'beaten' }),
    game('Hollow', { rating: { score: 70, as: 'stars' } }),
    game('Secret', { playState: 'beaten', hidesProgress: true }),
    game('Static', { playState: 'dropped' }),
  ];
  const years = toYears(games, {
    ...nothing,
    finishes: [
      { gameId: 'Ember', day: '2026-09-03' },
      { gameId: 'Secret', day: '2026-01-03' },
    ],
    byHand: [
      ...inMonths('Ember', '2026-08'),
      ...inMonths('Hollow', '2026-02', '2026-03', '2026-04', '2026-09', '2025-12'),
      ...inMonths('Static', '2026'),
    ],
  });
  expect([...years.keys()]).toEqual([2026, 2025]);
  const list = years.get(2026)!;
  expect(list.map((each) => describeGameYear(each, 2026))).toEqual([
    'Aug to Sep, beaten',
    'Feb to Apr, Sep, playing',
    'January',
    'Some time in 2026, dropped',
  ]);
  // Nobody knows today what it was then.
  expect(describeGameYear(years.get(2025)![0], 2025)).toBe('December');
  expect(countBeaten(list)).toBe(1);
  expect(averageStars(list)).toBe(4.3);
  expect(describeYear(list)).toBe('You played 4 games and beat 1 of them.');
  expect(monthsWithGames(list).map(({ month }) => month)).toEqual([9, 8, 4, 3, 2, 1]);
  const back = lookBack(list, 2026, new Date(2026, 11, 28));
  expect(back.favorites.map((each) => each.game.title)).toEqual(['Ember', 'Hollow']);
  expect(back.firstBeaten).toMatchObject({ game: { title: 'Ember' }, month: 9 });
  expect(back.longest).toMatchObject({ game: { title: 'Hollow' }, months: 4 });
  expect(back.busiest).toEqual({ month: 9, count: 2 });
  expect(back.goingOn.map(({ title }) => title)).toEqual(['Hollow']);
  expect(lookBack(list, 2026, new Date(2026, 5, 1)).goingOn).toEqual([]);
  expect(JSON.stringify([back.firstBeaten, back.favorites])).not.toContain('Secret');
});

it('names months in a row together, and looks back from the end of December through January', () => {
  expect([[3], [1, 2], [1, 3, 4, 5]].map(describeMonths)).toEqual(['March', 'Jan to Feb', 'Jan, Mar to May']);
  const days = [new Date(2026, 11, 25), new Date(2026, 11, 26), new Date(2027, 0, 31), new Date(2027, 1, 1)];
  expect(days.map(yearToLookBackOn)).toEqual([null, 2026, 2026, null]);
});
