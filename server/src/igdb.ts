/**
 * What this service asks IGDB, how it picks the best games from the answers, and what it makes of them for the
 * app. No network in here, so all of it can be tested by itself.
 */
import type { FoundGame, Genre, OtherTitle } from './format.ts';

/** The parts of IGDB's answers we use. Any field can be missing. */
export type IgdbMatch = {
  id: number;
  name?: string;
  game_type?: number;
  total_rating_count?: number;
  alternative_names?: { name?: string; comment?: string }[];
  game_localizations?: { name?: string; region?: { name?: string }; cover?: { image_id?: string } }[];
};
export type IgdbGame = IgdbMatch & {
  first_release_date?: number;
  cover?: { image_id?: string };
  genres?: number[];
  themes?: number[];
  platforms?: { id: number; name?: string }[];
  release_dates?: { platform?: number; y?: number; release_region?: number }[];
  websites?: { type?: number; url?: string }[];
  summary?: string;
  involved_companies?: {
    company?: { name?: string; start_date?: number };
    developer?: boolean;
    publisher?: boolean;
  }[];
  game_modes?: number[];
  multiplayer_modes?: {
    offlinemax?: number;
    offlinecoopmax?: number;
    onlinemax?: number;
    onlinecoopmax?: number;
  }[];
};

const maxResults = 20;
const mostGuesses = 3;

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

/**
 * Japanese titles are typed without the spaces, dots and Roman numerals IGDB may have in them. This
 * asks for titles with the same start and end, and `hasTitle` then picks. Null when that is too little.
 */
export function looseTitlesQuery(text: string): string | null {
  const letters = [...text].filter((letter) => hasOtherScript(letter));
  if (letters.length < 2) return null;
  const parts = [letters.slice(0, 2).join(''), letters.slice(-2).join('')];
  return (
    'fields name,game_type,total_rating_count,alternative_names.name,game_localizations.name; ' +
    'where version_parent = null & ' +
    parts
      .map((part) => `(alternative_names.name ~ *"${part}"* | game_localizations.name ~ *"${part}"*)`)
      .join(' & ') +
    '; limit 500;'
  );
}

export const detailsQuery = (ids: number[]) =>
  'fields name,game_type,total_rating_count,alternative_names.name,alternative_names.comment,' +
  'game_localizations.name,game_localizations.region.name,game_localizations.cover.image_id,first_release_date,cover.image_id,genres,themes,platforms.name,' +
  'release_dates.platform,release_dates.y,release_dates.release_region,websites.type,websites.url,' +
  // Never `storyline`: it tells the whole plot.
  'summary,involved_companies.company.name,involved_companies.company.start_date,involved_companies.developer,involved_companies.publisher,game_modes,' +
  'multiplayer_modes.offlinemax,multiplayer_modes.offlinecoopmax,multiplayer_modes.onlinemax,multiplayer_modes.onlinecoopmax; ' +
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
const numbers = new Map(
  numerals.map((numeral, at) => [numeral, String([2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16][at])]),
);

/**
 * Also takes "Kings Field 2" for "King's Field II". A lone I, V or X stays a letter, or Mega Man X
 * would be Mega Man 10.
 */
function loosen(text: string): string {
  const words = simplify(text.replace(/['’`]/g, ''));
  if (!hasOtherScript(words))
    return words
      .split(' ')
      .map((word) => numbers.get(word) ?? word)
      .join(' ');
  // Japanese has no spaces between words, and there a V or X at the end of a title is nearly always a number.
  return words
    .replace(/[a-z]+/g, (word) => ({ v: '5', x: '10' })[word] ?? numbers.get(word) ?? word)
    .replaceAll(' ', '');
}

/** Whole words only, except in writing that doesn't separate them. */
const contains = (title: string, wanted: string) =>
  hasOtherScript(wanted) ? title.includes(wanted) : ` ${title} `.includes(` ${wanted} `);

/** Whether any title we know of has the typed words in it. Other titles are only there when they were asked for. */
export function hasTitle(typed: string, matches: IgdbMatch[]): boolean {
  const wanted = loosen(typed);
  return matches.some((match) =>
    [match, ...(match.alternative_names ?? []), ...(match.game_localizations ?? [])].some(({ name }) =>
      contains(loosen(name ?? ''), wanted),
    ),
  );
}

/** Splits "Kings Field 2 JP" in the title and the region, which no title has in it. */
export function splitRegion(text: string): { title: string; region: string | null } {
  const [ending, word = ''] =
    /\s+\(?(jpn?|japan|japanese|usa?|eu|europe|european|pal|korean?)( version)?\)?$/i.exec(text) ?? [];
  if (!ending) return { title: text, region: null };
  return { title: text.slice(0, -ending.length), region: /^jp/i.test(word) ? 'Japan' : toRegion(word) };
}

const modType = 5;

/** The ids to show: the exact title first, then games with that title elsewhere, then titles that contain it, best known first. */
export function rankMatches(typed: string, matches: IgdbMatch[]): number[] {
  const wanted = loosen(typed);
  const closeness = (match: IgdbMatch) => {
    const [own, ...others] = [
      match,
      ...(match.alternative_names ?? []),
      ...(match.game_localizations ?? []),
    ].map(({ name }) => loosen(name ?? ''));
    const titles = [own ?? '', ...others];
    if (own === wanted) return 0;
    if (others.includes(wanted)) return 1;
    // Mods often start with the name of the game they change, and people usually want that game.
    if (match.game_type === modType) return 3;
    return titles.some((title) => contains(title, wanted)) ? 2 : 3;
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

/** IGDB's numbers for where a release was. 8 is worldwide. */
const releaseRegions: Record<string, number> = { Europe: 1, 'North America': 2, Japan: 5, Korea: 9 };
const worldwide = 8;

/** The other title to show: what was typed, or else one from a region that sets the game apart. */
export function pickOtherTitle(typed: string, game: IgdbMatch): OtherTitle | null {
  const wanted = loosen(typed);
  const own = loosen(game.name ?? '');
  const others = otherTitles(game);

  const same = own === wanted ? [] : others.filter(({ title }) => loosen(title) === wanted);
  const typedOne = same.find(({ region }) => region) ?? same[0];
  if (typedOne) return { ...typedOne, typed: true };
  const regional = others.find(({ title, region }) => region && !hasOtherScript(title));
  return regional ? { ...regional, typed: false } : null;
}

/** Every title but its own, with the region when IGDB says so. */
function otherTitles(game: IgdbMatch): { title: string; region: string | null }[] {
  const own = loosen(game.name ?? '');
  return [
    ...(game.game_localizations ?? []).map(({ name, region }) => ({
      title: name,
      region: toRegion(region?.name),
    })),
    ...(game.alternative_names ?? [])
      .filter(({ comment }) => !notOnBox.test(comment ?? ''))
      .map(({ name, comment }) => ({ title: name, region: toRegion(comment) })),
  ].flatMap(({ title, region }) => (title && loosen(title) !== own ? [{ title, region }] : []));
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

const longestDescription = 1200;

/** The summary as plain text. A long one ends after a whole sentence, or else a whole word. */
export function toDescription(summary = ''): string | null {
  const text = summary
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length <= longestDescription) return text || null;
  const start = text.slice(0, longestDescription);
  const sentence = /^[^]*[.!?…]["'”’)]?(?=\s)/.exec(start)?.[0];
  if (sentence && sentence.length > longestDescription / 2) return sentence;
  return `${start.slice(0, start.lastIndexOf(' ') + 1 || start.length).trim()}…`;
}

const mostCompanies = 2;

function companies(game: IgdbGame, role: 'developer' | 'publisher'): string[] {
  const names = (game.involved_companies ?? []).flatMap((one) =>
    one[role] && one.company?.name ? [one.company.name.trim()] : [],
  );
  return [...new Set(names)];
}

const yearOf = (seconds: number) => new Date(seconds * 1000).getUTCFullYear();

/**
 * The first publisher first. IGDB lists them in any order and doesn't say who was first, so this goes
 * by three signs: a company that began after the game came out can't be it, one that also made the
 * game often is, and so is one the summary names. Otherwise IGDB's order stays.
 */
function publishers(game: IgdbGame): string[] {
  const makers = companies(game, 'developer');
  const release = game.first_release_date;
  const tooYoung = new Set(
    (game.involved_companies ?? []).flatMap(({ company }) =>
      company?.name &&
      company.start_date !== undefined &&
      release !== undefined &&
      yearOf(company.start_date) > yearOf(release)
        ? [company.name.trim()]
        : [],
    ),
  );
  const rank = (name: string) =>
    tooYoung.has(name) ? 3 : makers.includes(name) ? 0 : game.summary?.includes(name) ? 1 : 2;
  return companies(game, 'publisher').sort((a, b) => rank(a) - rank(b));
}

/** How many can play. IGDB often says only that it is more than one. */
export function countPlayers({ game_modes: modes = [], multiplayer_modes: counts = [] }: IgdbGame) {
  const [single, massive] = [1, 5];
  const alone = modes.includes(single);
  const most = (...keys: (keyof (typeof counts)[number])[]) =>
    Math.max(0, ...counts.flatMap((count) => keys.map((key) => count[key] ?? 0)));
  const here = most('offlinemax', 'offlinecoopmax');
  const online = most('onlinemax', 'onlinecoopmax');
  const isOnline = online > 1 || modes.includes(massive);
  const together = modes.some((mode) => mode !== single && mode !== massive);

  const parts: string[] = [];
  if (here > 1) parts.push(alone ? `1-${here}` : here === 2 ? '2' : `2-${here}`);
  else if (together && !isOnline) parts.push(alone ? '1 or more' : '2 or more');
  else if (alone) parts.push('1');
  if (isOnline) parts.push(online > 1 ? `${online} online` : parts.length ? 'online' : 'Online');
  return parts.join(', ') || null;
}

const coverAddress = (imageId: string, size: string) =>
  `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;

const toCover = (imageId: string | undefined): FoundGame['cover'] =>
  imageId && /^\w+$/.test(imageId)
    ? { small: coverAddress(imageId, 'cover_big'), large: coverAddress(imageId, '1080p') }
    : null;

function webAddress(address: string | undefined): string | null {
  if (!address || !URL.canParse(address)) return null;
  const { protocol, href } = new URL(address);
  return protocol === 'https:' || protocol === 'http:' ? href : null;
}

export function toFoundGame(game: IgdbGame, typed = ''): FoundGame {
  const link = (type: number) =>
    webAddress(game.websites?.find((site) => site.type === type && webAddress(site.url))?.url);
  return {
    id: `igdb:${game.id}`,
    title: game.name ?? '',
    alsoCalled: pickOtherTitle(typed, game),
    region: null,
    year:
      game.first_release_date === undefined
        ? null
        : new Date(game.first_release_date * 1000).getUTCFullYear(),
    releases: (game.platforms ?? []).flatMap(({ id, name }) => {
      if (!name) return [];
      const years = (game.release_dates ?? []).flatMap((date) =>
        date.platform === id && date.y ? [date.y] : [],
      );
      return [{ platform: name, year: years.length ? Math.min(...years) : null }];
    }),
    genre: pickGenre(game.genres, game.themes),
    description: toDescription(game.summary),
    developers: companies(game, 'developer').slice(0, mostCompanies),
    publishers: publishers(game).slice(0, mostCompanies),
    players: countPlayers(game),
    cover: toCover(game.cover?.image_id),
    links: {
      wiki: link(websiteTypes.wiki),
      wikipedia: link(websiteTypes.wikipedia),
      official: link(websiteTypes.official),
    },
  };
}

/**
 * The release of one region by itself: King's Field II of 1995 and its Japanese cover, next to the
 * King's Field sold elsewhere. Null when IGDB knows nothing that sets it apart. It never borrows the
 * cover of another region, because a wrong one is worse than none.
 */
function toRelease(game: IgdbGame, region: string, title: string | null): FoundGame | null {
  const place = releaseRegions[region];
  const dates = game.release_dates ?? [];
  // The game as a whole is already this release when it came out nowhere else.
  if (dates.length > 0 && dates.every(({ release_region: where }) => where === place)) return null;
  const local = dates.filter(({ release_region: where }) => where === place);
  const cover = toCover(
    (game.game_localizations ?? []).find((there) => toRegion(there.region?.name) === region && there.cover)
      ?.cover?.image_id,
  );
  if (local.length === 0 && !cover) return null;

  const whole = toFoundGame(game);
  const years = local.flatMap(({ y }) => (y ? [y] : []));
  const here = dates.filter(({ release_region: where }) => where === place || where === worldwide);
  const platforms = (game.platforms ?? []).filter(({ id }) => here.some(({ platform }) => platform === id));
  const regional = title
    ? null
    : (otherTitles(game).find((one) => one.region === region && !hasOtherScript(one.title)) ?? null);
  return {
    ...whole,
    id: `${whole.id}@${region.toLowerCase().replaceAll(' ', '-')}`,
    title: title ?? whole.title,
    alsoCalled: title
      ? { title: whole.title, region: null, typed: false }
      : regional && { ...regional, typed: false },
    region,
    year: years.length ? Math.min(...years) : whole.year,
    releases: local.length
      ? toFoundGame({ ...game, platforms, release_dates: here }).releases
      : whole.releases,
    cover,
  };
}

/** What the player sees, best match first. A region's release comes right before the game as a whole. */
export function toResults(typed: string, askedRegion: string | null, details: IgdbGame[]): FoundGame[] {
  const wanted = loosen(typed);
  const byId = new Map(details.map((game) => [game.id, game]));
  const games = rankMatches(typed, details).map((id) => {
    const game = byId.get(id)!;
    const own = loosen(game.name ?? '') === wanted;
    const there = otherTitles(game).find(
      ({ title, region }) => loosen(title) === wanted && region && (!askedRegion || region === askedRegion),
    );
    return { game, own, there };
  });
  // In Japan, King's Field II is one game and not the other that has this title in the US.
  const known = games.some(({ there }) => there);
  const exact = known || games.some(({ own }) => own);
  let guesses = 0;
  /** For part of a title, such as "Zelda Ocarina of Time JP" or 時のオカリナ, the best few get theirs too. */
  const guess = (game: IgdbGame) => {
    if (exact || guesses === mostGuesses) return null;
    const words = loosen(game.name ?? '').split(' ');
    const part = otherTitles(game).find(
      ({ title, region }) =>
        region && (!askedRegion || region === askedRegion) && contains(loosen(title), wanted),
    );
    const release = part
      ? toRelease(game, part.region!, part.title)
      : askedRegion && wanted.split(' ').every((word) => words.includes(word))
        ? toRelease(game, askedRegion, null)
        : null;
    if (release) guesses++;
    return release;
  };
  const found = games.map(({ game, own, there }) => {
    const release = there
      ? toRelease(game, there.region!, there.title)
      : askedRegion && own && !known
        ? toRelease(game, askedRegion, null)
        : guess(game);
    const whole = toFoundGame(game, typed);
    // With the release right above it, picking this one means the title it has elsewhere.
    if (release && whole.alsoCalled) whole.alsoCalled = { ...whole.alsoCalled, typed: false };
    return { release, whole };
  });
  const releases = found.flatMap(({ release }) => (release ? [release] : []));
  const results = askedRegion
    ? [...releases, ...found.map(({ whole }) => whole)]
    : found.flatMap(({ release, whole }) => (release ? [release, whole] : [whole]));
  return results.slice(0, maxResults);
}
