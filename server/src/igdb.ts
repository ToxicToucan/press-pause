import type { FoundGame, Genre } from './format.ts';

/** The parts of IGDB's answers we use. Any field can be missing. */
export type IgdbMatch = {
  id: number;
  name?: string;
  game_type?: number;
  total_rating_count?: number;
};
export type IgdbGame = {
  id: number;
  name?: string;
  first_release_date?: number;
  cover?: { image_id?: string };
  genres?: number[];
  themes?: number[];
  platforms?: { id: number; name?: string }[];
  release_dates?: { platform?: number; y?: number }[];
  websites?: { type?: number; url?: string }[];
};

const maxResults = 20;

/** Add-ons and patches. Mods, fan translations and remakes stay in, because people play those. */
const hiddenTypes = new Set([1, 13, 14]);

const websiteTypes = { official: 1, wiki: 2, wikipedia: 3 };

/** IGDB finds nothing for "NieR:Automata", so punctuation that joins words becomes a space. */
export function cleanSearch(typed: string): string {
  return typed
    .replace(/[™®©]/g, ' ')
    .normalize('NFKC')
    .replace(/[\p{Cc}"\\:;*]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const matchFields = 'fields name,game_type,total_rating_count;';

/** IGDB returns the newest entries first, so we read every match and rank them ourselves. */
export const searchQuery = (text: string) =>
  `search "${text}"; ${matchFields} where version_parent = null; limit 500;`;

/** IGDB's search misses most titles in other languages. This looks at those titles directly. */
export const otherTitlesQuery = (text: string) =>
  `${matchFields} where version_parent = null & ` +
  `(alternative_names.name ~ *"${text}"* | game_localizations.name ~ *"${text}"*); limit 100;`;

export const detailsQuery = (ids: number[]) =>
  'fields name,first_release_date,cover.image_id,genres,themes,platforms.name,' +
  'release_dates.platform,release_dates.y,websites.type,websites.url; ' +
  `where id = (${ids.join(',')}); limit ${ids.length};`;

export const hasOtherScript = (text: string) => /[^\p{Script=Latin}\P{L}]/u.test(text);

/** Ignores case, accents and punctuation. Japanese voicing marks stay, because they change the word. */
const simplify = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();

/** The ids to show, best first: the exact title, then titles that start with it, then the best known. */
export function rankMatches(typed: string, matches: IgdbMatch[]): number[] {
  const wanted = simplify(typed);
  const closeness = (name: string) => {
    const title = simplify(name);
    if (title === wanted) return 0;
    if (title.startsWith(`${wanted} `)) return 1;
    return ` ${title} `.includes(` ${wanted} `) ? 2 : 3;
  };
  const unique = new Map(matches.map((match) => [match.id, match]));
  return [...unique.values()]
    .filter((match) => match.name && !hiddenTypes.has(match.game_type ?? 0))
    .map((match) => ({
      id: match.id,
      closeness: closeness(match.name!),
      known: match.total_rating_count ?? 0,
    }))
    .sort((a, b) => a.closeness - b.closeness || b.known - a.known)
    .slice(0, maxResults)
    .map((match) => match.id);
}

/** IGDB gives a game several genres and we keep one, so the most telling comes first. */
const genreOrder: [Genre, { genres?: number[]; themes?: number[] }][] = [
  ['rpg', { genres: [12] }],
  ['fighting', { genres: [4] }],
  ['racing', { genres: [10] }],
  ['sports', { genres: [14] }],
  ['platformer', { genres: [8] }],
  ['horror', { themes: [19] }],
  ['strategy', { genres: [11, 15, 16, 24, 36] }],
  ['shooter', { genres: [5] }],
  ['puzzle', { genres: [9] }],
  ['simulation', { genres: [13] }],
  ['action', { genres: [25] }],
  ['mystery', { themes: [43] }],
  ['adventure', { genres: [2, 31, 34] }],
  ['action', { genres: [33], themes: [1] }],
  ['scifi', { themes: [18] }],
];

export function pickGenre(genres: number[] = [], themes: number[] = []): Genre | null {
  const found = genreOrder.find(
    ([, ids]) =>
      ids.genres?.some((id) => genres.includes(id)) || ids.themes?.some((id) => themes.includes(id)),
  );
  return found?.[0] ?? null;
}

const coverAddress = (imageId: string, size: string) =>
  `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;

function webAddress(address: string | undefined): string | null {
  if (!address || !URL.canParse(address)) return null;
  const { protocol, href } = new URL(address);
  return protocol === 'https:' || protocol === 'http:' ? href : null;
}

export function toFoundGame(game: IgdbGame): FoundGame {
  const link = (type: number) =>
    webAddress(game.websites?.find((site) => site.type === type && webAddress(site.url))?.url);
  const imageId = game.cover?.image_id;
  return {
    id: `igdb:${game.id}`,
    title: game.name ?? '',
    year: game.first_release_date === undefined ? null : new Date(game.first_release_date * 1000).getUTCFullYear(),
    releases: (game.platforms ?? []).flatMap(({ id, name }) => {
      if (!name) return [];
      const years = (game.release_dates ?? []).flatMap((date) => (date.platform === id && date.y ? [date.y] : []));
      return [{ platform: name, year: years.length ? Math.min(...years) : null }];
    }),
    genre: pickGenre(game.genres, game.themes),
    cover:
      imageId && /^\w+$/.test(imageId)
        ? { small: coverAddress(imageId, 'cover_big'), large: coverAddress(imageId, '1080p') }
        : null,
    links: {
      wiki: link(websiteTypes.wiki),
      wikipedia: link(websiteTypes.wikipedia),
      official: link(websiteTypes.official),
    },
  };
}
