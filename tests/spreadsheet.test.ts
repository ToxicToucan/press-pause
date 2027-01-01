/** Reading and writing Excel files, and what bringing one in does to the journal. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { strToU8, unzipSync, strFromU8, zipSync } from 'fflate';

import { blankEntry } from '@/domain/journal/entry';
import { gamesSheet, originalSheet, wasPlayed } from '@/domain/files/spreadsheet';
import { longestCell, readWorkbook, writeWorkbook, type Sheet } from '@/domain/files/xlsx';
import { openJournal, type Journal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';
import { createSpreadsheet } from '@/storage/spreadsheet';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
let journal: Journal;
beforeEach(async () => {
  journal = await openJournal(openNodeDriver(path()), fakeTools());
});
afterEach(() => journal.close());

const preview = (file: Uint8Array) => journal.spreadsheet.preview(file, false);
const csv = (...lines: string[]) => strToU8(lines.join('\r\n'));
const bringIn = async (file: Uint8Array) => journal.spreadsheet.apply(await preview(file));
const byTitle = async (title: string) => (await journal.games.list()).find((game) => game.title === title)!;
const nothing = { added: [], changed: [], problems: [], unused: [] };

/** Changes cells of the Games sheet the way a person would in Excel. The hidden copy stays. */
async function edited(change: (rows: Record<string, string | number | null>[]) => void) {
  const sheets = readWorkbook(await createSpreadsheet(journal));
  const make = (name: string, alter: boolean): Sheet => {
    const { rows, hidden } = sheets.find((sheet) => sheet.name === name)!;
    const titles = rows[0].cells.map((cell) => cell!.text);
    const list = rows
      .slice(1)
      .map(({ cells }) =>
        Object.fromEntries(titles.map((title, at) => [title, cells[at]?.number ?? cells[at]?.text ?? null])),
      );
    if (alter) change(list);
    return {
      name,
      hidden,
      columns: titles.map((title) => ({ title, kind: 'text', width: 10 })),
      rows: list.map((row) => titles.map((title) => row[title] ?? null)),
    };
  };
  return writeWorkbook([make(gamesSheet, true), make(originalSheet, false)]);
}

it('writes text, numbers, percentages and days, and reads them back', () => {
  const rows = [
    ['=1+1 & <b> "é" 日本 🎮 _x0041_ \n next', 4.5, 47.3, '2026-12-24'],
    ['x'.repeat(longestCell + 5) + '', null, null, null],
    ['bad \u0001\uD800 letters', 0, 0, null],
  ];
  const [sheet] = readWorkbook(
    writeWorkbook([
      {
        name: 'A & B',
        columns: (['text', 'number', 'percent', 'date'] as const).map((kind) => ({
          title: kind,
          kind,
          width: 9,
        })),
        rows,
      },
    ]),
  );
  expect(sheet.name).toBe('A & B');
  const cells = sheet.rows.slice(1).map((row) => row.cells.map((cell) => cell?.text));
  expect(cells[0].slice(0, 3)).toEqual([rows[0][0], '4.5', '47.3%']);
  expect(sheet.rows[1].cells[3]?.number).toBe(46_380);
  expect(cells[1][0]).toHaveLength(longestCell);
  expect(cells[2]).toEqual(['bad  letters', '0', '0%']);
});

it('exports the journal and finds nothing to change when it comes straight back', async () => {
  await addSampleGame(journal);
  const { id } = await journal.games.add({
    title: '1942',
    platform: 'NES',
    genre: 'shooter',
    releaseYear: 1984,
  });
  await journal.games.setStatus(id, {
    playState: 'beaten',
    story: 47.3,
    rating: { score: 90, as: 'stars' },
    finishedOn: '2025-02-03',
    review: 'One\nTwo',
    archived: true,
  });
  await journal.playTime.setTotal(id, 95);
  await journal.collections.save(null, { name: 'Cozy, warm', gameIds: [id] });
  const file = await createSpreadsheet(journal);
  expect(readWorkbook(file).map(({ name, hidden }) => [name, hidden])).toEqual([
    ['Games', false],
    ['Journal', false],
    ['Sessions', false],
    ['Characters', false],
    ['Places', false],
    ['Achievements', false],
    ['Events', false],
    [originalSheet, true],
  ]);
  expect(await preview(file)).toMatchObject({ ...nothing, same: 2, kept: 0 });
});

it('leaves what is hidden out of the file', async () => {
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(id, { story: 73.1, hidesProgress: true });
  const secret = await journal.entries.add({ ...blankEntry, gameId: id, kind: 'note', text: 'The twist' });
  await journal.hidden.set(id, 'entry', secret.id, { parts: ['text'], label: null });
  const file = await createSpreadsheet(journal);
  const all = Object.values(unzipSync(file))
    .map((bytes) => strFromU8(bytes))
    .join('');
  expect(all).not.toMatch(/twist|0\.731/);
  // And the empty cell doesn't erase it.
  expect(await preview(file)).toMatchObject({ ...nothing, same: 1 });
});

it('brings back only what was changed in Excel, and undoes it', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch', platform: 'PC' });
  await journal.games.setStatus(id, {
    playState: 'playing',
    rating: { score: 60, as: 'stars' },
    review: 'Fine',
  });
  await journal.playTime.setTotal(id, 95);
  const file = await edited(([row]) => {
    row.Status = 'Beaten';
    row.Review = null;
    row.Collections = 'Cozy; Short';
    row['Hours played'] = 3.6;
  });
  // Since the export, on the phone.
  await journal.games.setStatus(id, { rating: { score: 100, as: 'stars' } });
  await journal.playTime.setTotal(id, 155);
  const before = await journal.games.find(id);

  const plan = await preview(file);
  expect(plan.changed[0].lines).toEqual([
    'Status: Playing → Beaten',
    'Hours played: 2.6 → 4.6',
    'Collections: empty → Cozy; Short',
    'Review: Fine → empty',
  ]);
  const undo = await journal.spreadsheet.apply(plan);
  expect(await journal.games.find(id)).toMatchObject({
    playState: 'beaten',
    rating: { score: 100, as: 'stars' },
    review: null,
    playMinutes: 276,
  });
  expect((await journal.collections.list()).map(({ name, gameIds }) => [name, gameIds])).toEqual([
    ['Cozy', [id]],
    ['Short', [id]],
  ]);
  await undo();
  expect(await journal.games.find(id)).toEqual({
    ...before,
    updatedAt: expect.any(String),
    stateChangedAt: expect.any(String),
  });
  expect(await journal.collections.list()).toEqual([]);
});

it('stops counting games as finished when a list with beaten ones is undone', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  const changes = await journal.games.listStateChanges();
  const file = await edited((rows) => {
    rows[0].Status = 'Beaten';
    rows.push({ ...rows[0], ID: null, Title: 'Night Ferry' });
  });
  const undo = await bringIn(file);
  expect(await journal.player.finished()).toEqual({ played: 0, before: 2 });
  await undo();
  expect(await journal.player.finished()).toEqual({ played: 0, before: 0 });
  expect(await byTitle('Tidewatch')).toMatchObject({
    playState: 'playing',
    finishedOn: null,
  });
  expect(await journal.games.listStateChanges()).toEqual(changes);
});

it('still reads files from when Tried it was called Started', async () => {
  const tide = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(tide.id, { playState: 'started' });
  const old = unzipSync(await createSpreadsheet(journal));
  for (const [name, part] of Object.entries(old)) {
    if (name.endsWith('.xml')) old[name] = strToU8(strFromU8(part).replaceAll('Tried it', 'Started'));
  }
  expect(readWorkbook(zipSync(old))[0].rows[1].cells.map((cell) => cell?.text)).toContain('Started');
  expect(await preview(zipSync(old))).toMatchObject({ ...nothing, kept: 0, same: 1 });
  await bringIn(csv('Title,Status', 'Night Ferry,Started'));
  expect(await byTitle('Night Ferry')).toMatchObject({ playState: 'started' });
});

it('takes a copied row with a new title for a new game', async () => {
  await journal.games.add({ title: 'Tidewatch', platform: 'PC' });
  const file = await edited((rows) => rows.unshift({ ...rows[0], Title: 'Tidewatch 2' }));
  const plan = await preview(file);
  expect(plan.changed).toEqual([]);
  expect(plan.added.map(({ values }) => values.title)).toEqual(['Tidewatch 2']);
});

it('takes a rating typed into its own file in any way, without reading the others anew', async () => {
  for (const title of ['Tidewatch', 'Red Relay']) {
    const { id } = await journal.games.add({ title });
    await journal.games.setStatus(id, { rating: { score: 80, as: 'stars' } });
  }
  const file = await edited((rows) => {
    rows.find(({ Title }) => Title === 'Tidewatch')!.Stars = 8.7;
  });
  const plan = await preview(file);
  expect(plan).toMatchObject({ same: 1, notes: [] });
  expect(plan.changed.map(({ lines }) => lines)).toEqual([['Stars: 4 stars → 4.35 stars']]);
  await journal.spreadsheet.apply(plan);
  expect((await byTitle('Tidewatch')).rating).toEqual({ score: 87, as: 'ten' });
});

it('reads a list made in another program, and only fills in what is empty', async () => {
  const mine = await journal.games.add({ title: 'lantern hollow', platform: 'Switch' });
  await journal.games.setStatus(mine.id, { playState: 'playing' });
  const file = readFileSync(join(__dirname, 'fixtures/game-list.xlsx'));
  const plan = await preview(file);
  expect(plan).toMatchObject({ kept: 1, unused: ['Shelf color'] });
  expect(plan.notes).toEqual(['Scores go up to 10 in this list, so 10 is five stars.']);
  expect(plan.problems).toEqual([
    'Row 7, Tidewatch: Status says “Vibing”',
    'Row 7, Tidewatch: Finished on says “last summer”',
  ]);
  const undo = await journal.spreadsheet.apply(plan);
  expect(await byTitle('lantern hollow')).toMatchObject({
    playState: 'playing',
    rating: { score: 90, as: 'ten' },
    overall: 100,
    finishedOn: '2025-03-14',
    playMinutes: 750,
    ownership: 'owned',
    releaseYear: 2021,
  });
  expect(await byTitle('1942')).toMatchObject({ platform: 'NES', overall: 12.5, playState: 'notStarted' });
  expect(await byTitle('Night & Day')).toMatchObject({
    rating: { score: 80, as: 'ten' },
    playMinutes: 210,
    playState: 'onHold',
  });
  const tide = await byTitle('Tidewatch');
  expect(tide).toMatchObject({ platform: 'PC', wantsToBuy: true, rating: { score: 70, as: 'ten' } });
  expect((await journal.games.listCopies(tide.id)).map(({ platform }) => platform)).toEqual(['PC', 'PS5']);
  // The second time there is nothing left to do.
  expect(await preview(file)).toMatchObject({ added: [], changed: [] });
  await undo();
  expect((await journal.games.list()).map(({ title }) => title)).toEqual(['lantern hollow']);
});

it('reaches the hours in a list, also after a corrected total and a deleted session', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.sessions.add({
    ...{ id: 's', gameId: id, place: 'Pier', doing: null, nextStep: null, accomplished: null, notes: null },
    ...{ playedAt: '2026-01-01T20:00:00.000Z', minutes: 95 },
  });
  await journal.playTime.setTotal(id, 30);
  await journal.sessions.remove('s');
  expect((await byTitle('Tidewatch')).playMinutes).toBe(0);
  const before = await journal.playTime.find(id);
  const undo = await journal.spreadsheet.apply(await preview(strToU8('Title,Hours played\nTidewatch,12')));
  expect((await byTitle('Tidewatch')).playMinutes).toBe(12 * 60);
  await undo();
  expect(await journal.playTime.find(id)).toEqual(before);
});

it('adds another copy when a list has a game you own on something else', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch', platform: 'PC', releaseYear: 2020 });
  await bringIn(csv('Title,Platform,Year', 'Tidewatch,PS5,2022'));
  expect(await journal.games.listCopies(id)).toMatchObject([
    { platform: 'PC', releaseYear: 2020 },
    { platform: 'PS5', releaseYear: 2022 },
  ]);
});

it('says so when a title fits more than one game', async () => {
  await journal.games.add({ title: 'Tidewatch', platform: 'PC' });
  await journal.games.add({ title: 'Tidewatch', platform: 'PS5' });
  const plan = await preview(csv('Title,Platform,Stars', 'Tidewatch,,4', 'Tidewatch,PS5,3'));
  expect(plan.problems).toEqual([
    'Row 2: you have more than one game called Tidewatch, so this row was left out',
  ]);
  expect(plan.changed).toMatchObject([{ set: { rating: { score: 60, as: 'stars' } } }]);
});

it.each([
  ['commas, quotes and line breaks', csv('\uFEFFTitle,Review', '"Fire, Walk","He said ""hi""\r\nand left"')],
  ['semicolons', csv('Title;Review', 'Fire, Walk;"He said ""hi""\r\nand left"')],
  [
    'the alphabet of an older Excel',
    Uint8Array.from(
      Buffer.from('Title\tReview\nFire, Walk\t"He said ""hi""\r\nand left"\nPok\xe9\x92s\t', 'latin1'),
    ),
  ],
  [
    'UTF-16',
    Uint8Array.from(Buffer.from('\uFEFFTitle\tReview\nFire, Walk\t"He said ""hi""\r\nand left"', 'utf16le')),
  ],
])('reads CSV with %s', async (name, file) => {
  const { added } = await preview(file);
  expect(added[0].values).toMatchObject({ title: 'Fire, Walk', review: 'He said "hi"\r\nand left' });
  if (added[1]) expect(added[1].values.title).toBe('Poké’s');
});

it('reads a list of Steam games, from our own file or another program', async () => {
  await journal.games.add({ title: 'Tidewatch III' });
  const ours = await preview(
    csv(
      '\uFEFF"Title","Platform","Store","Format","Ownership","Hours played"',
      '"Tidewatch™ III","PC","Steam","Digital","Owned","12.6"',
      '"Ash Lantern","PC","Steam","Digital","Owned","0.1"',
      '"Pokéfarm 日本","PC","Steam","Digital","Owned",""',
    ),
  );
  expect(ours).toMatchObject({
    problems: [],
    unused: [],
    changed: [{ title: 'Tidewatch III' }],
  });
  expect(ours.notes).toEqual([expect.stringContaining('come in as Tried it')]);
  expect(ours.added.map((game) => [game.values.title, game.values.playState, wasPlayed(game)])).toEqual([
    ['Ash Lantern', 'started', true],
    ['Pokéfarm 日本', undefined, false],
  ]);
  const other = await preview(
    csv(
      'appid,name,playtime_forever,genres,release_date',
      '10,Mossgate®,754,"Indie, Action","12 Mar, 2021"',
      '20,Fernway,0,Indie,',
    ),
  );
  expect(other.added[0].values).toEqual({
    title: 'Mossgate',
    platform: 'PC',
    store: 'Steam',
    format: 'digital',
    ownership: 'owned',
    hours: 12.6,
    genre: 'action',
    releaseYear: 2021,
    playState: 'started',
  });
  await journal.spreadsheet.apply(other);
  expect(await byTitle('Mossgate')).toMatchObject({
    playMinutes: 756,
    playState: 'started',
  });
  // Coming back with the same list adds nothing.
  expect(await preview(csv('appid,name,playtime_forever', '10,Mossgate®,754', '20,Fernway,0'))).toMatchObject(
    { ...nothing, same: 2 },
  );
});

it('reads the list our Playnite export makes', async () => {
  const { added, problems, notes } = await preview(
    csv(
      '"Title","Platform","Store","Status","Hours played","Stars","Favorite","Release year"',
      '"Later","Sony PlayStation 2",,"Plan to Play","","5/100","","2001"',
      '"Never",,,"Not Played","","","",',
      '"Old Cart",,,"Played","0.1","","",',
      '"Tidewatch","PC","Steam","Beaten","12.5","87/100","Yes","2021"',
    ),
  );
  expect({
    problems,
    notes: notes.filter((note) => !note.startsWith('Scores')),
  }).toEqual({ problems: [], notes: [] });
  expect(added.map(({ values }) => values)).toMatchObject([
    {
      platform: 'Sony PlayStation 2',
      playState: 'notStarted',
      wantsToPlay: true,
      rating: { score: 5 },
    },
    { playState: 'notStarted' },
    { playState: 'started', hours: 0.1 },
    {
      playState: 'beaten',
      store: 'Steam',
      rating: { score: 87 },
      favorite: true,
      releaseYear: 2021,
    },
  ]);
});

it('works out which way round a list writes its days', async () => {
  const days = async (dayFirst: boolean, ...written: string[]) =>
    (
      await journal.spreadsheet.preview(
        csv('Title,Finished', ...written.map((day, i) => `G${i},${day}`)),
        dayFirst,
      )
    ).added.map(({ values }) => values.finishedOn);
  expect(await days(false, '3/4/2026', '24/12/2025')).toEqual(['2026-04-03', '2025-12-24']);
  expect(await days(true, '3/4/2026', '12/24/25')).toEqual(['2026-03-04', '2025-12-24']);
  expect(await days(true, '3/4/2026')).toEqual(['2026-04-03']);
  expect(await days(false, '3/4/2026', '2026-01-02T10:00:00Z')).toEqual(['2026-03-04', '2026-01-02']);
});

it('saves all of an import or none of it', async () => {
  const plan = await preview(csv('Title', 'One', 'Two'));
  plan.added[0].values.title = '';
  await expect(journal.spreadsheet.apply(plan)).rejects.toThrow();
  expect(await journal.games.list()).toEqual([]);
});

it('reads the games of a journal with more notes than it reads rows', async () => {
  const column = (title: string) => ({ title, kind: 'text' as const, width: 20 });
  const notes = Array.from({ length: 6_000 }, (_, i) => [`Note ${i}`]);
  const games = { name: gamesSheet, columns: [column('Title')], rows: [['Dune']] };
  const plan = await preview(
    writeWorkbook([games, { name: 'Notes', columns: [column('Note')], rows: notes }]),
  );
  expect(plan.added.map(({ values }) => values.title)).toEqual(['Dune']);
  // That many games are still too many.
  await expect(preview(writeWorkbook([{ ...games, rows: notes }]))).rejects.toThrow(/too big/);
});

it('refuses files it can’t read, in words the player can use', async () => {
  const bomb = zipSync({ 'xl/workbook.xml': new Uint8Array(101_000_000) });
  for (const [file, words] of [
    [Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0), /old Excel format or has a password/],
    [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0, 0), /isn't an Excel file/],
    [Uint8Array.of(0x50, 0x4b, 3, 4, 9), /isn't an Excel file/],
    [zipSync({ 'Index/Document.iwa': strToU8('x') }), /isn't an Excel file/],
    [bomb, /too big/],
    [csv('Title', ...Array.from({ length: 5_002 }, (_, i) => `G${i}`)), /too big/],
    [csv('Color,Size', 'red,4'), /a column called Title/],
    [csv('Title,Platform'), /no games/],
  ] as const) {
    await expect(preview(file)).rejects.toThrow(words);
  }
  expect(await journal.games.list()).toEqual([]);
});
