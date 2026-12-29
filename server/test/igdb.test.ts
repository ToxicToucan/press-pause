import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanSearch,
  countPlayers,
  detailsQuery,
  hasOtherScript,
  hasTitle,
  looseTitlesQuery,
  pickGenre,
  pickOtherTitle,
  rankMatches,
  splitRegion,
  toDescription,
  toFoundGame,
  toResults,
  type IgdbGame,
} from '../src/igdb.ts';

const nothingAbout = { description: null, developers: [], publishers: [], players: null };

test('typed text cannot break out of the query, and joined words are split', () => {
  assert.equal(cleanSearch('  NieR:Automata™ '), 'NieR Automata');
  assert.equal(cleanSearch('a"; fields *; \\'), 'a fields');
  assert.equal(cleanSearch('a＂b'), 'a b');
  assert.equal(cleanSearch("Link's Awakening"), "Link's Awakening");
});

test('other alphabets are noticed, accents and numbers are not', () => {
  assert.equal(hasOtherScript('ドラキュラ'), true);
  assert.equal(hasOtherScript('Pokémon 2'), false);
});

test('the exact title comes first, then the best known, and add-ons are left out', () => {
  const ids = rankMatches('zelda', [
    { id: 1, name: 'My Zelda Mod', game_type: 5 },
    { id: 2, name: 'The Legend of Zelda', total_rating_count: 500 },
    { id: 3, name: 'Zelda Costumes', game_type: 1 },
    { id: 4, name: 'Zelda II' },
    { id: 5, name: 'ZELDA!' },
    { id: 2, name: 'The Legend of Zelda', total_rating_count: 500 },
    { id: 6 },
  ]);
  assert.deepEqual(ids, [5, 2, 4, 1]);
});

test('a well-known game comes before mods that start with its name', () => {
  const ids = rankMatches('Ocarina of Time', [
    { id: 1, name: 'Ocarina of Time Redux', game_type: 5, total_rating_count: 3 },
    { id: 2, name: 'The Legend of Zelda: Ocarina of Time', total_rating_count: 2000 },
  ]);
  assert.deepEqual(ids, [2, 1]);
});

test('an exact title in another language counts as exact', () => {
  const ids = rankMatches('悪魔城ドラキュラ', [
    { id: 1, name: 'Sequel', total_rating_count: 900, alternative_names: [{ name: '悪魔城ドラキュラX' }] },
    { id: 2, name: 'Original', total_rating_count: 50, game_localizations: [{ name: '悪魔城ドラキュラ' }] },
  ]);
  assert.deepEqual(ids, [2, 1]);
});

// The titles are real, the rest is made up. In Japan each one has the number after.
const first = { id: 1, name: "King's Field", total_rating_count: 40 };
const second = {
  id: 2,
  name: "King's Field",
  total_rating_count: 30,
  alternative_names: [
    { name: 'KF2', comment: 'Acronym' },
    { name: "King's Field II", comment: 'Japanese title' },
  ],
};
const third = {
  id: 3,
  name: "King's Field II",
  total_rating_count: 20,
  game_localizations: [{ name: "King's Field III", region: { name: 'Japan' } }],
};

test('a title from another region is found, and ranks right after the same title here', () => {
  const games = [first, second, third];
  for (const typed of ["King's Field II", 'Kings Field 2', 'king’s field ii']) {
    assert.deepEqual(rankMatches(typed, games), [3, 2, 1]);
  }
  assert.deepEqual(rankMatches('Kings Field 3', games), [3, 1, 2]);
  assert.deepEqual(
    rankMatches('Mega Man X', [
      { id: 1, name: 'Mega Man 10', total_rating_count: 9 },
      { id: 2, name: 'Mega Man X' },
    ]),
    [2, 1],
  );
});

test('the other title says where it is from, and whether it was typed', () => {
  const japan = { title: "King's Field II", region: 'Japan' };
  assert.deepEqual(pickOtherTitle('Kings Field 2', second), { ...japan, typed: true });
  assert.deepEqual(pickOtherTitle("King's Field", second), { ...japan, typed: false });
  assert.deepEqual(pickOtherTitle('KF2', second), { ...japan, typed: false });
  assert.deepEqual(pickOtherTitle('Kings Field 2', third), {
    title: "King's Field III",
    region: 'Japan',
    typed: false,
  });
  assert.equal(pickOtherTitle("King's Field", first), null);
  // A title in another script or from nowhere in particular only shows when it was typed.
  const other = {
    id: 4,
    name: 'Castle',
    alternative_names: [{ name: '城', comment: 'Japanese title' }, { name: 'Keep' }],
  };
  assert.equal(pickOtherTitle('castle', other), null);
  assert.deepEqual(pickOtherTitle('城', other), { title: '城', region: 'Japan', typed: true });
  assert.deepEqual(pickOtherTitle('keep', other), { title: 'Keep', region: null, typed: true });
});

test('it is known when no title has the words, and a region at the end can go', () => {
  assert.equal(hasTitle('Kings Field 2', [first, third]), true);
  assert.equal(hasTitle('Lylat Wars', [{ id: 1, name: 'War of Lylat' }]), false);
  for (const typed of ['Kings Field 2 JP', 'Kings Field 2 (Japan)', 'Kings Field 2 Japanese version']) {
    assert.deepEqual(splitRegion(typed), { title: 'Kings Field 2', region: 'Japan' });
  }
  assert.equal(splitRegion('Contra PAL').region, 'Europe');
  assert.equal(splitRegion('Contra US').region, 'North America');
  assert.deepEqual(splitRegion('Japan'), { title: 'Japan', region: null });
});

const sold = {
  ...second,
  cover: { image_id: 'us' },
  game_localizations: [{ region: { name: 'Japan' }, cover: { image_id: 'jp' } }],
  platforms: [
    { id: 7, name: 'PlayStation' },
    { id: 9, name: 'PlayStation 3' },
    { id: 38, name: 'PSP' },
  ],
  first_release_date: Date.UTC(1995, 6, 21) / 1000,
  release_dates: [
    { platform: 7, y: 1995, release_region: 5 },
    { platform: 7, y: 1996, release_region: 2 },
    { platform: 38, y: 2007, release_region: 5 },
    { platform: 9, y: 2007, release_region: 2 },
  ],
};
const short = (typed: string, region: string | null, games: Parameters<typeof toResults>[2]) =>
  toResults(typed, region, games).map(({ id, title }) => `${id} ${title}`);

test("a region's release is a result of its own, with its cover and years", () => {
  const [us, japan, whole, ...rest] = toResults('Kings Field 2', null, [first, sold, third]);
  assert.equal(us!.id, 'igdb:3');
  assert.deepEqual(
    rest.map(({ id }) => id),
    ['igdb:1'],
  );
  assert.deepEqual(
    { ...japan, links: null, genre: null },
    {
      id: 'igdb:2@japan',
      title: "King's Field II",
      alsoCalled: { title: "King's Field", region: null, typed: false },
      region: 'Japan',
      year: 1995,
      releases: [
        { platform: 'PlayStation', year: 1995 },
        { platform: 'PSP', year: 2007 },
      ],
      genre: null,
      ...nothingAbout,
      cover: {
        small: 'https://images.igdb.com/igdb/image/upload/t_cover_big/jp.jpg',
        large: 'https://images.igdb.com/igdb/image/upload/t_1080p/jp.jpg',
      },
      links: null,
    },
  );
  assert.equal(whole!.title, "King's Field");
  assert.ok(whole!.cover!.small.endsWith('/us.jpg'));
  assert.equal(whole!.alsoCalled!.typed, false);
});

test('a typed region puts its release first, and only the game that has the title there', () => {
  const games = [first, sold, { ...third, release_dates: sold.release_dates }];
  assert.equal(short('Kings Field 2', 'Japan', games)[0], "igdb:2@japan King's Field II");
  assert.equal(short('Kings Field 2', 'Japan', games).filter((line) => line.includes('@')).length, 1);
  // Without a title of its own there, it keeps the one it has.
  assert.equal(short("King's Field", 'Japan', [sold])[0], "igdb:2@japan King's Field");
});

test('no release of its own when nothing sets it apart, and never the cover of another region', () => {
  assert.deepEqual(short('Kings Field 2', null, [second]), ["igdb:2 King's Field"]);
  const onlyThere = { ...sold, release_dates: [{ platform: 7, y: 1995, release_region: 5 }] };
  assert.deepEqual(short('Kings Field 2', null, [onlyThere]), ["igdb:2 King's Field"]);
  assert.equal(toResults('Kings Field 2', null, [{ ...sold, game_localizations: [] }])[0]!.cover, null);
});

test('Japanese titles match without the dots, spaces and Roman numerals', () => {
  const titled = (name: string) => [{ id: 1, name: 'X', game_localizations: [{ name }] }];
  assert.equal(hasTitle('キングスフィールド2', titled('キングスフィールドII')), true);
  assert.equal(hasTitle('クロノトリガー', titled('クロノ・トリガー')), true);
  assert.equal(hasTitle('聖剣伝説3', titled('聖剣伝説 3')), true);
  assert.equal(hasTitle('ドラゴンクエスト5', titled('ドラゴンクエストV 天空の花嫁')), true);
  assert.equal(hasTitle('時のオカリナ', titled('ゼルダの伝説 時のオカリナ')), true);
  assert.equal(hasTitle('クロノクロス', titled('クロノ・トリガー')), false);
  // Voicing marks change the word.
  assert.equal(hasTitle('ハイオ', titled('バイオ')), false);
  const query = looseTitlesQuery('クロノトリガー 2')!;
  assert.ok(query.includes('*"クロ"*') && query.includes('*"ガー"*'));
  assert.equal(looseTitlesQuery('城 2'), null);
});

test('part of a title brings up the release too, for a few games at most', () => {
  const japanese = {
    ...sold,
    name: 'The Tale of Kings: Field of Time',
    alternative_names: [{ name: '王の伝説 時の野', comment: 'Japanese title' }],
  };
  assert.equal(
    short('Tale Field of Time', 'Japan', [japanese])[0],
    'igdb:2@japan The Tale of Kings: Field of Time',
  );
  assert.equal(short('Tale Field of Time', null, [japanese]).length, 1);
  assert.equal(short('時の野', null, [japanese])[0], 'igdb:2@japan 王の伝説 時の野');
  assert.equal(short('Something Else', 'Japan', [japanese]).length, 1);
  const many = Array.from({ length: 6 }, (_, at) => ({ ...japanese, id: at + 10 }));
  assert.equal(short('Tale Field', 'Japan', many).filter((line) => line.includes('@')).length, 3);
});

test('at most 20 results', () => {
  const many = Array.from({ length: 60 }, (_, id) => ({ id, name: `Game ${id}` }));
  assert.equal(rankMatches('game', many).length, 20);
});

test('one genre is chosen from several', () => {
  assert.equal(pickGenre([31, 8], [1, 19]), 'platformer');
  assert.equal(pickGenre([5, 31], [19, 21]), 'horror');
  assert.equal(pickGenre([5], [1, 19]), 'shooter');
  assert.equal(pickGenre([9, 31], [1]), 'adventure');
  assert.equal(pickGenre([9, 31], [43]), 'puzzle');
  assert.equal(pickGenre([31], [1]), 'adventure');
  assert.equal(pickGenre([], [18]), 'scifi');
  assert.equal(pickGenre([7]), null);
  assert.equal(pickGenre(), null);
});

test('a full game is translated', () => {
  assert.deepEqual(
    toFoundGame({
      id: 7,
      name: 'Lantern Keep',
      first_release_date: Date.UTC(1986, 0, 1) / 1000,
      cover: { image_id: 'co1abc' },
      genres: [8],
      platforms: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3 }],
      release_dates: [{ platform: 1, y: 1988 }, { platform: 1, y: 1986 }, { platform: 1 }, { y: 1970 }],
      websites: [
        { type: 2, url: 'javascript:alert(1)' },
        { type: 2, url: 'https://example.com/wiki' },
        { type: 3, url: 'nonsense' },
      ],
      summary: '  Light the  lamps. ',
      involved_companies: [
        { company: { name: 'Made-up Works' }, developer: true },
        { company: { name: 'Port House' } },
        { company: { name: 'Paper Moon' }, publisher: true },
        { company: { name: 'Second Room' }, developer: true },
        { company: { name: 'Made-up Works' }, developer: true },
        { company: { name: 'Third Room' }, developer: true },
        { developer: true },
      ],
      game_modes: [1, 2],
      multiplayer_modes: [{ offlinemax: 2 }, { offlinemax: 0, onlinemax: 1 }],
    }),
    {
      id: 'igdb:7',
      title: 'Lantern Keep',
      alsoCalled: null,
      region: null,
      year: 1986,
      releases: [
        { platform: 'A', year: 1986 },
        { platform: 'B', year: null },
      ],
      genre: 'platformer',
      description: 'Light the lamps.',
      developers: ['Made-up Works', 'Second Room'],
      publishers: ['Paper Moon'],
      players: '1-2',
      cover: {
        small: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1abc.jpg',
        large: 'https://images.igdb.com/igdb/image/upload/t_1080p/co1abc.jpg',
      },
      links: { wiki: 'https://example.com/wiki', wikipedia: null, official: null },
    },
  );
});

test('a game IGDB knows almost nothing about still works', () => {
  assert.deepEqual(toFoundGame({ id: 8, name: 'X', cover: { image_id: '../x' } }), {
    id: 'igdb:8',
    title: 'X',
    alsoCalled: null,
    region: null,
    year: null,
    releases: [],
    genre: null,
    ...nothingAbout,
    cover: null,
    links: { wiki: null, wikipedia: null, official: null },
  });
});

test('games from before 1970 keep their year', () => {
  assert.equal(
    toFoundGame({ id: 9, name: 'Old', first_release_date: Date.UTC(1962, 3, 1) / 1000 }).year,
    1962,
  );
});

test('says how many can play, and nothing when IGDB does not know', () => {
  const cases: [Parameters<typeof countPlayers>[0], string | null][] = [
    [{ id: 1 }, null],
    [{ id: 1, game_modes: [1] }, '1'],
    [{ id: 1, game_modes: [1, 3] }, '1 or more'],
    [{ id: 1, game_modes: [2] }, '2 or more'],
    [{ id: 1, game_modes: [1, 2], multiplayer_modes: [{ offlinemax: 4 }, { offlinecoopmax: 2 }] }, '1-4'],
    [{ id: 1, game_modes: [2], multiplayer_modes: [{ offlinemax: 2 }] }, '2'],
    [{ id: 1, game_modes: [1, 2], multiplayer_modes: [{ onlinemax: 16 }] }, '1, 16 online'],
    [{ id: 1, game_modes: [1, 5] }, '1, online'],
    [{ id: 1, game_modes: [5] }, 'Online'],
  ];
  for (const [game, wanted] of cases) assert.equal(countPlayers(game), wanted);
});

test('a long description ends after a whole sentence, and the plot is never asked for', () => {
  assert.equal(toDescription('  \n '), null);
  assert.equal(toDescription('One.\r\n\r\n\r\n\r\nTwo.'), 'One.\n\nTwo.');
  const long = toDescription('A lamp goes out. '.repeat(200))!;
  assert.ok(long.length <= 1200 && long.endsWith('goes out.'));
  const endless = toDescription('lamp '.repeat(500))!;
  assert.ok(endless.length <= 1201 && endless.endsWith('lamp…'));
  assert.ok(!detailsQuery([1]).includes('storyline'));
});

test('the first publisher comes before those of later releases', () => {
  const at = (year: number) => Date.UTC(year, 5, 1) / 1000;
  const from = (involved_companies: IgdbGame['involved_companies'], summary?: string) =>
    toFoundGame({ id: 1, name: 'X', first_release_date: at(1982), summary, involved_companies }).publishers;
  const late = { company: { name: 'Phone Games', start_date: at(2000) }, publisher: true };
  const plain = { company: { name: 'Paper Moon', start_date: at(1970) }, publisher: true };
  const maker = { company: { name: 'Made-up Works' }, developer: true, publisher: true };
  const named = { company: { name: 'Port House' }, publisher: true };

  assert.deepEqual(from([late, plain, maker]), ['Made-up Works', 'Paper Moon']);
  assert.deepEqual(from([plain, named], 'Released by Port House in 1982.'), ['Port House', 'Paper Moon']);
  // Without a sign, IGDB's order stays, and one that came later is better than none.
  assert.deepEqual(from([plain, named]), ['Paper Moon', 'Port House']);
  assert.deepEqual(from([late]), ['Phone Games']);
});
