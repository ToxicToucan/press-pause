import type { FoundGame, Genre, OtherTitle } from './format.ts';

/** The parts of IGDB's answers we use. Any field can be missing. */
export type IgdbMatch = {
  id: number;
  name?: string;
  game_type?: number;
  total_rating_count?: number;
  alternative_names?: { name?: string; comment?: string }[];
  game_localizations?: { name?: string; region?: { name?: string } }[];
};
export type IgdbGame = IgdbMatch & {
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
  'fields name,game_type,total_rating_count,alternative_names.name,game_localizations.name; ' +
  'where version_parent = null & ' +
  `(alternative_names.name ~ *"${text}"* | game_localizations.name ~ *"${text}"*); limit 100;`;

export const detailsQuery = (ids: number[]) =>
  'fields name,game_type,total_rating_count,alternative_names.name,alternative_names.comment,' +
  'game_localizations.name,game_localizations.region.name,first_release_date,cover.image_id,genres,themes,platforms.name,' +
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

const numerals = ['ii', 'iii', 'iv', 'vi', 'vii', 'viii', 'ix', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi'];
const numbers = new Map(numerals.map((numeral, at) => [numeral, String([2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16][at])]));

/**
 * Also takes "Kings Field 2" for "King's Field II". A lone I, V or X stays a letter, or Mega Man X
 * would be Mega Man 10.
 */
const loosen = (text: string) =>
  simplify(text.replace(/['’`]/g, ''))
    .split(' ')
    .map((word) => numbers.get(word) ?? word)
    .join(' ');

/** Whether any title we know of has the typed words in it. Other titles are only there when they were asked for. */
export function hasTitle(typed: string, matches: IgdbMatch[]): boolean {
  const wanted = ` ${loosen(typed)} `;
  return matches.some((match) =>
    [match, ...(match.alternative_names ?? []), ...(match.game_localizations ?? [])].some(({ name }) =>
      ` ${loosen(name ?? '')} `.includes(wanted),
    ),
  );
}

/** "Kings Field 2 JP" without the region, which no title has in it. */
export const withoutRegion = (text: string) =>
  text.replace(/\s+\(?(jpn?|japan|japanese|usa?|eu|europe|european|pal)( version)?\)?$/i, '');

const modType = 5;

/** The ids to show: the exact title first, then games with that title elsewhere, then titles that contain it, best known first. */
export function rankMatches(typed: string, matches: IgdbMatch[]): number[] {
  const wanted = loosen(typed);
  const closeness = (match: IgdbMatch) => {
    const [own, ...others] = [match, ...(match.alternative_names ?? []), ...(match.game_localizations ?? [])].map(
      ({ name }) => loosen(name ?? ''),
    );
    const titles = [own, ...others];
    if (own === wanted) return 0;
    if (others.includes(wanted)) return 1;
    // Mods often start with the name of the game they change, and people usually want that game.
    if (match.game_type === modType) return 3;
    return titles.some((title) => ` ${title} `.includes(` ${wanted} `)) ? 2 : 3;
  };
  const unique = new Map(matches.map((match) => [match.id, match]));
  return [...unique.values()]
    .filter((match) => match.name && !hiddenTypes.has(match.game_type ?? 0))
    .map((match) => ({
      id: match.id,
      closeness: closeness(match),
      known: match.total_rating_count ?? 0,
    }))
    .sort((a, b) => a.closeness - b.closeness || b.known - a.known)
    .slice(0, maxResults)
    .map((match) => match.id);
}

const regions: [RegExp, string][] = [
  [/japan/i, 'Japan'],
  [/korea/i, 'Korea'],
  [/europe|\bEU\b|\bPAL\b/i, 'Europe'],
  [/north america|\bUSA?\b/i, 'North America'],
];
const toRegion = (words = '') => regions.find(([pattern]) => pattern.test(words))?.[1] ?? null;

/** What IGDB calls titles that no box ever had on it. */
const notOnBox = /acronym|abbreviat|working|code ?name|translat/i;

/** The other title to show: what was typed, or else one from a region that sets the game apart. */
export function pickOtherTitle(typed: string, game: IgdbMatch): OtherTitle | null {
  const wanted = loosen(typed);
  const own = loosen(game.name ?? '');
  const others = [
    ...(game.game_localizations ?? []).map(({ name, region }) => ({ title: name, region: toRegion(region?.name) })),
    ...(game.alternative_names ?? [])
      .filter(({ comment }) => !notOnBox.test(comment ?? ''))
      .map(({ name, comment }) => ({ title: name, region: toRegion(comment) })),
  ].flatMap(({ title, region }) => (title && loosen(title) !== own ? [{ title, region }] : []));

  const same = own === wanted ? [] : others.filter(({ title }) => loosen(title) === wanted);
  const typedOne = same.find(({ region }) => region) ?? same[0];
  if (typedOne) return { ...typedOne, typed: true };
  const regional = others.find(({ title, region }) => region && !hasOtherScript(title));
  return regional ? { ...regional, typed: false } : null;
}

/** IGDB gives a game several genres and we keep one, so the most telling comes first. */
export function pickGenre(genres: number[] = [], themes: number[] = []): Genre | null {
  const has = (...ids: number[]) => ids.some((id) => genres.includes(id));
  const about = (id: number) => themes.includes(id);
  const [action, scifi, horror, survival, mystery] = [1, 18, 19, 21, 43];
  const [shooter, puzzle, adventure] = [5, 9, 31];

  if (has(12)) return 'rpg';
  if (has(4)) return 'fighting';
  if (has(10)) return 'racing';
  if (has(14)) return 'sports';
  if (has(8)) return 'platformer';
  // Doom has monsters and Resident Evil has guns. Survival is what tells them apart.
  if (about(horror) && (about(survival) || !has(shooter))) return 'horror';
  if (has(11, 15, 16, 24, 36)) return 'strategy';
  if (has(shooter)) return 'shooter';
  // Zelda counts as a puzzle game too, but Professor Layton has no action.
  if (has(puzzle) && !(has(adventure) && about(action))) return 'puzzle';
  if (has(13)) return 'simulation';
  if (has(25)) return 'action';
  if (about(mystery)) return 'mystery';
  if (has(2, adventure, 34)) return 'adventure';
  if (has(33) || about(action)) return 'action';
  return about(scifi) ? 'scifi' : null;
}

const coverAddress = (imageId: string, size: string) =>
  `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;

function webAddress(address: string | undefined): string | null {
  if (!address || !URL.canParse(address)) return null;
  const { protocol, href } = new URL(address);
  return protocol === 'https:' || protocol === 'http:' ? href : null;
}

export function toFoundGame(game: IgdbGame, typed = ''): FoundGame {
  const link = (type: number) =>
    webAddress(game.websites?.find((site) => site.type === type && webAddress(site.url))?.url);
  const imageId = game.cover?.image_id;
  return {
    id: `igdb:${game.id}`,
    title: game.name ?? '',
    alsoCalled: pickOtherTitle(typed, game),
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
