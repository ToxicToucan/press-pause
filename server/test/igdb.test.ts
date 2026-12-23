import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanSearch, hasOtherScript, pickGenre, rankMatches, toFoundGame } from '../src/igdb.ts';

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
    }),
    {
      id: 'igdb:7',
      title: 'Lantern Keep',
      year: 1986,
      releases: [{ platform: 'A', year: 1986 }, { platform: 'B', year: null }],
      genre: 'platformer',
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
    year: null,
    releases: [],
    genre: null,
    cover: null,
    links: { wiki: null, wikipedia: null, official: null },
  });
});

test('games from before 1970 keep their year', () => {
  assert.equal(toFoundGame({ id: 9, name: 'Old', first_release_date: Date.UTC(1962, 3, 1) / 1000 }).year, 1962);
});
