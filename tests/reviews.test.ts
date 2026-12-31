import type { Game } from '@/domain/games/game';
import { addUp } from '@/domain/games/numbers';
import { parseParts, partsToOffer, toParts } from '@/domain/games/review';
import { search } from '@/domain/journal/search';
import { toYears } from '@/domain/games/year';
import { describeHours, describeYearPicture, fitTitle, yearPicture } from '@/domain/pictures/year-picture';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const open = (where = path()) => openJournal(openNodeDriver(where), fakeTools());
const replay = { kind: 'replay', name: null, keepLinks: false } as const;
const thought = { kind: 'first', text: 'The bell scares me', day: '2026-01-02' } as const;

it('keeps every thought and the review apart, in each playthrough', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const music = [{ name: 'Music', score: 90, as: 'stars' as const }];
  await journal.games.setStatus(id, {
    rating: { score: 100, as: 'stars' },
    review: 'Loved it',
    partRatings: music,
  });
  const later = await journal.reviews.add(id, {
    ...thought,
    kind: 'later',
    text: 'Still good',
    day: '2026-05-01',
  });
  await journal.reviews.add(id, thought);
  const before = await journal.reviews.list(id);
  expect(before.map(({ text }) => text)).toEqual(['The bell scares me', 'Still good']);

  const { before: first, id: second } = await journal.playthroughs.start(id, replay);
  expect(await journal.reviews.list(id)).toEqual([]);
  // Stars start as they were, for the parts too.
  expect(await journal.games.find(id)).toMatchObject({
    rating: { score: 100, as: 'stars' },
    review: null,
    partRatings: music,
  });
  await journal.games.setStatus(id, {
    rating: { score: 40, as: 'stars' },
    review: 'Too long',
    partRatings: [{ name: 'Music', score: 20, as: 'stars' }],
  });
  await journal.reviews.add(id, { ...thought, text: 'Shorter than I remember' });
  expect(search(await journal.search.records(), 'bell')).toEqual([]);
  expect(search(await journal.search.records(), 'shorter')).toMatchObject([{ kind: 'review', gameId: id }]);

  await journal.playthroughs.switchTo(first);
  expect(await journal.reviews.list(id)).toEqual(before);
  expect(await journal.games.find(id)).toMatchObject({
    rating: { score: 100, as: 'stars' },
    review: 'Loved it',
    partRatings: music,
  });
  const text = await readableCopy(journal, id);
  expect(text).toContain('Music: 4.5 of 5 stars');
  expect(text).toContain('- First impressions (2026-01-02): The bell scares me');
  expect(text).not.toContain('Shorter');

  await journal.reviews.edit(later, { ...thought, kind: 'midway', text: ' Better ', day: '2026-01-03' });
  expect((await journal.reviews.list(id))[1]).toMatchObject({ kind: 'midway', text: 'Better' });
  await expect(journal.reviews.add(id, { ...thought, text: ' ' })).rejects.toThrow('Write something');

  await journal.playthroughs.remove(second);
  await journal.trash.erase('run', second);
  expect(await journal.reviews.list(id)).toHaveLength(2);
  await journal.close();
});

it('deletes, brings back, backs up and erases thoughts', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(id, { partRatings: [{ name: 'Bosses', score: 60, as: 'stars' }] });
  const one = await journal.reviews.add(id, thought);
  await journal.reviews.remove(one);
  expect(await journal.trash.list()).toMatchObject([{ kind: 'review', title: thought.text }]);
  await journal.trash.restore('review', one);
  const list = await journal.reviews.list(id);
  expect(list).toHaveLength(1);

  const copy = await open(otherPath());
  await copy.backup.restore(await journal.backup.create());
  expect(await copy.reviews.list(id)).toEqual(list);
  expect((await copy.games.find(id))?.partRatings).toEqual([{ name: 'Bosses', score: 60, as: 'stars' }]);
  await copy.close();

  await journal.reviews.remove(one);
  await journal.trash.erase('review', one);
  await journal.reviews.add(id, thought);
  await journal.games.remove(id);
  await journal.trash.eraseAll();
  const { counts } = JSON.parse(await journal.backup.create()) as { counts: Record<string, number> };
  expect(counts).toMatchObject({ reviews: 0, playthroughs: 0, games: 0 });
  await journal.close();
});

it('reads only real ratings and offers the names used before', () => {
  expect(toParts('[{"name":"Music","stars":4.5},{"name":"","stars":3},{"name":"A","stars":9},null]')).toEqual(
    [{ name: 'Music', score: 90, as: 'stars' }],
  );
  expect(toParts('oops')).toEqual([]);
  expect(toParts(null)).toEqual([]);
  expect(
    parseParts([
      { name: ' Boss  fights ', rating: { score: 80, as: 'stars' } },
      { name: 'boss fights', rating: { score: 20, as: 'stars' } },
      { name: 'Music', rating: null },
    ]),
  ).toEqual([{ name: 'Boss fights', score: 80, as: 'stars' }]);
  expect(
    partsToOffer(
      [[{ name: 'Bosses', score: 60, as: 'stars' }], [{ name: 'music', score: 60, as: 'stars' }]],
      [{ name: 'Story' }],
    ),
  ).toEqual(['Bosses', 'music', 'Gameplay', 'Looks']);
});

it('still counts a beaten game as beaten once it is played again, unless that playthrough is gone', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(id, { playState: 'beaten' });
  const { before } = await journal.playthroughs.start(id, replay);
  expect((await journal.games.find(id))?.playState).toBe('playing');
  expect(await journal.playTime.listBeaten()).toEqual([id]);
  await journal.playthroughs.remove(before);
  expect(await journal.playTime.listBeaten()).toEqual([]);
  await journal.close();
});

const game = (id: string, change: Partial<Game> = {}) =>
  ({ id, title: id, playMinutes: 0, hidesProgress: false, ...change }) as Game;
const at = '2026-03-01T12:00:00.000Z';

it('puts a year on a picture without what the player keeps to themselves', () => {
  const games = [
    game('Long'),
    game('Short'),
    game('Untimed'),
    game('Secret', { hidesProgress: true }),
    game('Old'),
  ];
  const spent = [
    { gameId: 'Long', at, minutes: 125 },
    { gameId: 'Short', at, minutes: 30 },
    { gameId: 'Untimed', at, minutes: null },
    { gameId: 'Old', at: '2025-03-01T12:00:00.000Z', minutes: 500 },
  ];
  const list = toYears(games, {
    marks: spent.map((each) => ({ gameId: each.gameId, at: each.at, kind: 'played' })),
    changes: [],
    finishes: [
      { gameId: 'Long', day: '2026-02-01' },
      { gameId: 'Long', day: '2026-03-01' },
      { gameId: 'Secret', day: '2026-03-01' },
    ],
    byHand: [],
  }).get(2026)!;
  const minutes = new Map([
    ['Long', 125],
    ['Short', 30],
  ]);
  const input = { list, year: 2026, minutes, leftOut: [] as string[], hidesTime: false };
  expect(describeYearPicture(yearPicture(input))).toBe(
    '2026 in games. 4 games. 1 beaten. Busiest in March. 2.5 h played. Long. Secret. Short. Untimed',
  );
  const less = yearPicture({ ...input, leftOut: ['Long'], hidesTime: true });
  expect(describeYearPicture(less)).toBe('2026 in games. 3 games. Busiest in March. Secret. Short. Untimed');
  // A game played without a time is still one that was played.
  expect(addUp(games, spent, [], 2026)).toMatchObject({ played: 3, unknown: 1 });
});

it('cuts long titles, counting wide letters twice', () => {
  expect(fitTitle('Short', 10)).toBe('Short');
  expect(fitTitle('A very long title', 10)).toBe('A very lo…');
  expect(fitTitle('ゼルダの伝説', 9)).toBe('ゼルダの…');
});

it('never says more time than was played', () => {
  expect([45, 60, 95, 599, 600, 6779, 72_000].map(describeHours)).toEqual([
    '45 min',
    '1 h',
    '1.5 h',
    '9.9 h',
    '10 h',
    '112 h',
    '1,200 h',
  ]);
});
