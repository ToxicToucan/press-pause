/** Stands in for IGDB with made-up games, for `npm run sample` and for tests. */
import type { IgdbGame, IgdbMatch } from './igdb.ts';

/** Made-up games in IGDB's shape, so the app can be built and tested without keys. */
export const sampleGames: (IgdbMatch & IgdbGame)[] = [
  {
    id: 1,
    name: 'Lantern Keep',
    game_type: 0,
    total_rating_count: 900,
    first_release_date: Date.UTC(1986, 8, 26) / 1000,
    genres: [8, 31],
    themes: [1, 19],
    summary:
      'The lamps of Lantern Keep went out in one night, and nobody inside remembers why. Climb eleven crooked floors with a whip and a candle, and light the way back down.',
    involved_companies: [
      { company: { name: 'Made-up Works' }, developer: true, publisher: false },
      { company: { name: 'Paper Moon Games' }, developer: false, publisher: true },
    ],
    game_modes: [1, 2],
    multiplayer_modes: [{ offlinemax: 2 }],
    platforms: [
      { id: 101, name: 'Sample Disk System' },
      { id: 102, name: 'Sample Entertainment System' },
    ],
    release_dates: [
      { platform: 101, y: 1986 },
      { platform: 102, y: 1988 },
      { platform: 102, y: 1987 },
    ],
    websites: [
      { type: 2, url: 'https://example.com/wiki/Lantern_Keep' },
      { type: 3, url: 'https://example.com/wikipedia/Lantern_Keep' },
      { type: 1, url: 'https://example.com/lantern-keep' },
    ],
  },
  {
    id: 2,
    name: 'Lantern Keep II: The Long Stair',
    game_type: 0,
    total_rating_count: 400,
    first_release_date: Date.UTC(1990, 2, 1) / 1000,
    // No such picture, so this shows what the app does when a cover fails to load.
    cover: { image_id: 'sample0missing' },
    genres: [12],
    platforms: [{ id: 102, name: 'Sample Entertainment System' }],
  },
  // A remake with the same title, and nothing else known about it.
  { id: 3, name: 'Lantern Keep', game_type: 8, total_rating_count: 20 },
  { id: 4, name: 'Lantern Keep: Extra Costumes', game_type: 1 },
  { id: 5, name: 'Lantern Keep Uncensored', game_type: 5 },
  {
    id: 6,
    name: 'Harbor Nine',
    alternative_names: [{ name: 'Port Nine II', comment: 'Japanese title' }],
    game_localizations: [{ region: { name: 'Japan' }, cover: { image_id: 'sample0japan' } }],
    game_type: 0,
    first_release_date: Date.UTC(2021, 10, 5) / 1000,
    genres: [13],
    platforms: [{ id: 103, name: 'PC (Microsoft Windows)' }],
    release_dates: [
      { platform: 103, y: 2022, release_region: 2 },
      { platform: 103, y: 2021, release_region: 5 },
    ],
  },
];

/** IGDB's search looks at a game's own title, and the second query at the others. */
const titlesOf = (query: string, game: IgdbMatch) =>
  query.startsWith('search') ? [game.name] : (game.alternative_names ?? []).map(({ name }) => name);

/** Stands in for Twitch and IGDB. Type "error" to see a failed lookup. */
export const sampleFetch: typeof fetch = async (input, init) => {
  if (String(input).includes('id.twitch.tv'))
    return Response.json({ access_token: 'sample', expires_in: 5_000_000 });
  const query = String(init?.body);
  const text = /"(.*?)"/.exec(query)?.[1]?.toLowerCase();
  if (text === 'error') return new Response('', { status: 500 });
  if (text)
    return Response.json(
      sampleGames.filter((game) =>
        titlesOf(query, game).some((title) => title?.toLowerCase().includes(text)),
      ),
    );
  const ids = /id = \((.*?)\)/.exec(query)?.[1]?.split(',').map(Number) ?? [];
  return Response.json(sampleGames.filter((game) => ids.includes(game.id)));
};
