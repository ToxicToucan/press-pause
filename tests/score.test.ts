/** One rating, however it is typed: stars, out of 10 or out of 100. */
import { toParts } from '@/domain/games/review';
import {
  describePercent,
  describeStars,
  numberIn,
  parseRating,
  makeRating,
  type Scale,
} from '@/domain/games/score';
import { readWorkbook } from '@/domain/files/xlsx';
import { openJournal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';
import { obsidianExport } from '@/storage/obsidian';
import { readableCopy } from '@/storage/readable-copy';
import { createSpreadsheet } from '@/storage/spreadsheet';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const open = (where = path()) => openJournal(openNodeDriver(where), fakeTools());

it('reads a rating the way people write one, in the scale that is picked', () => {
  const read = (typed: string, picked: Scale = 'stars') => {
    const rating = parseRating(typed, picked)!;
    const number = numberIn(rating.score, rating.as);
    // Opening it to type again never makes something else of it.
    expect(parseRating(String(number), rating.as)).toEqual(rating);
    return `${number} ${rating.as}, ${describeStars(rating)}`;
  };
  expect(read('4')).toBe('4 stars, 4 stars');
  expect(read('4', 'ten')).toBe('4 ten, 2 stars');
  expect(read('4', 'hundred')).toBe('4 hundred, 0.2 stars');
  expect(['4/10', '4/100', '75%', '8,75', '3.25', '1'].map((typed) => read(typed))).toEqual([
    '4 ten, 2 stars',
    '4 hundred, 0.2 stars',
    '75 hundred, 3.75 stars',
    '8.75 ten, 4.38 stars',
    '3.25 stars, 3.25 stars',
    '1 stars, 1 star',
  ]);
  // Too high for the scale, so it is the next one it fits.
  expect(['7.5', '87'].map((typed) => read(typed))).toEqual([
    '7.5 ten, 3.75 stars',
    '87 hundred, 4.35 stars',
  ]);
  expect(read('4.5 stars', 'hundred')).toBe('4.5 stars, 4.5 stars');
  expect(['', ' ', '0', '0%'].map((typed) => parseRating(typed, 'ten'))).toEqual([null, null, null, null]);
  for (const typed of ['101', '-3', 'great', '11/10', '6 stars', '120%', '8.7/']) {
    expect(() => parseRating(typed, 'stars')).toThrow('Write a rating such as 4.5, 8.7/10 or 87%.');
  }
  // Too low to show any other way.
  expect(parseRating('0.01%', 'stars')).toEqual({ score: 0.1, as: 'hundred' });
  for (let stars = 0.5; stars <= 5; stars += 0.5) expect(makeRating(stars, 'stars')!.score).toBe(stars * 20);
});

const at = "'2026-12-01T00:00:00.000Z'";
/** Before scores, with two playthroughs. The one that isn't open keeps its own stars. */
const rows = `
  INSERT INTO games (id, title, created_at, updated_at)
    VALUES ('g', 'Tidewatch', ${at}, ${at}), ('h', 'Red Relay', ${at}, ${at});
  INSERT INTO editions (id, game_id, created_at, updated_at)
    VALUES ('e', 'g', ${at}, ${at}), ('f', 'h', ${at}, ${at});
  INSERT INTO library_entries (game_id, play_state, stars, part_stars, created_at, updated_at)
    VALUES ('g', 'playing', 9, '[{"name":"Music","stars":3.5}]', ${at}, ${at}), ('h', 'playing', NULL, NULL, ${at}, ${at});
  INSERT INTO playthroughs (id, game_id, edition_id, is_current, play_state, stars, started_at, created_at, updated_at)
    VALUES ('p', 'g', 'e', 1, NULL, NULL, ${at}, ${at}, ${at}), ('q', 'g', 'e', 0, 'beaten', 1, ${at}, ${at}, ${at});
`;

it('turns the stars from before into scores, in the journal and in a backup from then', async () => {
  const before = migrations.findIndex((step) => step.includes('ADD COLUMN score'));
  const old = openNodeDriver(path());
  await old.exec(`${migrations.slice(0, before).join('\n')} ${rows} PRAGMA user_version = ${before};`);
  await old.close();
  const journal = await open();
  const check = async (one: typeof journal) => {
    expect(await one.games.find('g')).toMatchObject({
      rating: { score: 90, as: 'stars' },
      partRatings: [{ name: 'Music', score: 70, as: 'stars' }],
    });
    expect(await one.games.find('h')).toMatchObject({
      rating: null,
      partRatings: [],
    });
    await one.playthroughs.switchTo('q');
    expect((await one.games.find('g'))?.rating?.score).toBe(10);
    await one.playthroughs.switchTo('p');
    expect((await one.games.find('g'))?.rating?.score).toBe(90);
  };

  // The same rows, as the version before this one wrote them to a file.
  const file = JSON.parse(await journal.backup.create());
  file.schema = before;
  for (const table of ['library_entries', 'playthroughs']) {
    file.tables[table] = file.tables[table].map(({ score, score_as, ...row }: Record<string, unknown>) => ({
      ...row,
      stars: score && Number(score) / 100,
    }));
    file.hashes[table] = await digest(JSON.stringify(file.tables[table]));
  }
  const text = JSON.stringify(file);
  expect(text).not.toContain('"score"');
  expect(await journal.backup.preview(text)).toMatchObject({
    isSame: true,
    getsOlder: null,
  });
  await check(journal);
  const other = await open(otherPath());
  // That version had no table for finished games yet, and they are filled in from the play states.
  for (const table of ['finishes', 'badges']) {
    delete file.tables[table];
    delete file.counts[table];
    delete file.hashes[table];
  }
  await other.backup.restore(JSON.stringify(file));
  await check(other);
  await other.close();
  await journal.close();
});

it('reads parts with stars and with ratings, and nothing else', () => {
  const saved = [
    { name: 'Music', stars: 4.5 },
    { name: 'Story', score: 87, as: 'ten' },
    { name: 'A', score: 0, as: 'ten' },
    { name: 'B', score: 101, as: 'ten' },
    { name: 'C', stars: 9 },
    { name: 'D' },
  ];
  expect(toParts(JSON.stringify(saved))).toEqual([
    { name: 'Music', score: 90, as: 'stars' },
    { name: 'Story', score: 87, as: 'ten' },
  ]);
});

it('keeps a rating as it was given in a backup, a replay and every file', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const rating = parseRating('8.75', 'stars')!;
  const partRatings = [{ name: 'Music', ...parseRating('87%', 'stars')! }];
  await journal.games.setStatus(id, { rating, partRatings });
  const copy = await open(otherPath());
  await copy.backup.restore(await journal.backup.create());
  expect(await copy.games.find(id)).toMatchObject({ rating, partRatings });
  await copy.playthroughs.start(id, { kind: 'replay', name: null, keepLinks: false });
  expect(await copy.games.find(id)).toMatchObject({ rating, partRatings });
  await copy.close();

  const text = await readableCopy(journal, id);
  expect(text).toContain('4.38 of 5 stars');
  expect(text).toContain('Music: 4.35 of 5 stars');
  const note = (await obsidianExport(journal, 'Notes')).notes.find(({ path: at }) =>
    at.endsWith('Tidewatch.md'),
  );
  expect(note?.text).toContain('\nstars: 4.38\n');
  const file = await createSpreadsheet(journal);
  const [titles, row] = readWorkbook(file)[0].rows;
  expect(row.cells[titles.cells.findIndex((cell) => cell?.text === 'Stars')]?.text).toBe('4.38');
  expect(await journal.spreadsheet.preview(file, false)).toMatchObject({ changed: [], same: 1, notes: [] });
  await journal.close();
});

it('writes a percentage without decimals, and never 0% for a rating', () => {
  expect(describePercent({ score: 87 })).toBe('87%');
  expect(describePercent({ score: 87.5 })).toBe('88%');
  expect(describePercent({ score: 0.1 })).toBe('1%');
});
