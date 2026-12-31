/** Reads the answer of the lookup server. Anything odd in it is left out. */

import { bare } from '@/domain/world/person';

import {
  genres,
  maxCompanyLength,
  maxDescriptionLength,
  maxDetailLength,
  type Game,
  type Genre,
} from './game';
import { isSamePlatform } from './platform';

/** One game from the lookup server. `docs/GAME-LOOKUP.md` on the server's side has the format. */
export type FoundGame = {
  /** Starts with where it came from, such as igdb:1234. */
  id: string;
  title: string;
  /** Its title in another region, or the other title the player typed. */
  alsoCalled: { title: string; region: string | null; typed: boolean } | null;
  /** Set when this is the release of one region, such as Japan, with its own cover and years. */
  region: string | null;
  year: number | null;
  /** Each platform once, with its earliest year. */
  releases: { platform: string; year: number | null }[];
  genre: Genre | null;
  /** What it is about. The server leaves out what would give the story away. */
  description: string | null;
  developer: string | null;
  publisher: string | null;
  players: string | null;
  cover: { small: string; large: string } | null;
  wiki: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toText = (value: unknown, limit: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;

/** Both names when they fit, or else the first. */
function toCompanies(value: unknown): string | null {
  const names = (Array.isArray(value) ? value : []).flatMap((name) => toText(name, maxCompanyLength) ?? []);
  const all = names.join(', ');
  return (all.length <= maxCompanyLength ? all : names[0]) || null;
}

const toYear = (value: unknown) =>
  Number.isInteger(value) && Number(value) >= 1950 && Number(value) <= 2100 ? Number(value) : null;

function toOtherTitle(value: unknown): FoundGame['alsoCalled'] {
  const title = isRecord(value) ? toText(value.title, 200) : null;
  if (!isRecord(value) || !title) return null;
  return { title, region: toText(value.region, 40), typed: value.typed === true };
}

const toWebAddress = (value: unknown) =>
  typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value) ? value : null;

/**
 * One game from the answer. Null without an id or a title, and anything else that is wrong is left
 * empty.
 */
function toFoundGame(value: unknown): FoundGame | null {
  if (!isRecord(value)) return null;
  const id = toText(value.id, 100);
  const title = toText(value.title, 200);
  if (!id || !title) return null;
  const cover = isRecord(value.cover) ? value.cover : {};
  const small = toWebAddress(cover.small);
  const large = toWebAddress(cover.large);
  const releases = (Array.isArray(value.releases) ? value.releases : []).flatMap((release: unknown) => {
    const platform = isRecord(release) ? toText(release.platform, 60) : null;
    return isRecord(release) && platform ? [{ platform, year: toYear(release.year) }] : [];
  });
  return {
    id,
    title,
    alsoCalled: toOtherTitle(value.alsoCalled),
    region: toText(value.region, 40),
    year: toYear(value.year),
    releases,
    genre: typeof value.genre === 'string' && value.genre in genres ? (value.genre as Genre) : null,
    description: toText(value.description, maxDescriptionLength),
    developer: toCompanies(value.developers),
    publisher: toCompanies(value.publishers),
    players: toText(value.players, maxDetailLength),
    cover: small && large ? { small, large } : null,
    wiki: toWebAddress(isRecord(value.links) ? value.links.wiki : null),
  };
}

/** Takes what it understands and leaves out the rest. Throws when it isn't an answer at all. */
export function parseAnswer(body: unknown): FoundGame[] {
  if (!isRecord(body) || !Array.isArray(body.results)) throw new Error('Not a lookup answer.');
  return body.results.map(toFoundGame).filter((game) => game !== null);
}

export const describeFound = ({ region, year, releases }: FoundGame) =>
  [region, year, releases.map(({ platform }) => platform).join(', ')].filter(Boolean).join(' · ') ||
  'Nothing else known';

/** Tells games apart that share a title, such as King's Field, which is King's Field II in Japan. */
export const describeOtherTitle = ({ alsoCalled }: FoundGame) =>
  alsoCalled &&
  (alsoCalled.region ? `${alsoCalled.title} in ${alsoCalled.region}` : `Also called ${alsoCalled.title}`);

/** The number of a game in the lookup, the same for all of its regions. */
const wholeId = (id: string) => id.split('@')[0];

const plain = (title: string) => bare(title.replace(/[™®©]/g, '')).replace(/\s+/g, ' ');

/**
 * Which answer is this very game, or null when that isn't certain. A game that was never looked up
 * counts only when a single answer has its whole title and fits the platform and year the player gave.
 */
export function pickSame(
  found: FoundGame[],
  { title, officialTitle, lookupId, platform, releaseYear }: Game,
): FoundGame | null {
  if (lookupId)
    return (
      found.find(({ id }) => id === lookupId) ??
      found.find(({ id }) => wholeId(id) === wholeId(lookupId)) ??
      null
    );
  const fits = found.filter(
    (one) =>
      plain(one.title) === plain(officialTitle ?? title) &&
      (!platform || one.releases.some((release) => isSamePlatform(release.platform, platform))) &&
      (!releaseYear || [one, ...one.releases].some(({ year }) => year === releaseYear)),
  );
  return new Set(fits.map(({ id }) => wholeId(id))).size === 1 ? fits[0] : null;
}

/** The facts from the lookup that a player can also write. */
export const aboutOf = ({ description, developer, publisher, players }: FoundGame) => ({
  description: description ?? '',
  developer: developer ?? '',
  publisher: publisher ?? '',
  players: players ?? '',
});
export type About = ReturnType<typeof aboutOf>;

/**
 * Fills in what is empty and what an earlier pick filled in, so what the player wrote always stays.
 * `before` is what that earlier pick said.
 */
export function fillAbout(now: About, found: About, before?: About): About {
  const next = { ...now };
  for (const key of Object.keys(now) as (keyof About)[]) {
    if (!now[key].trim() || now[key] === before?.[key]) next[key] = found[key];
  }
  return next;
}

/** The words to put in the form. A game that already has a name keeps it, and so does a title the player typed. */
export function fillIn(found: FoundGame, game?: Pick<Game, 'title'>) {
  const only = found.releases.length === 1 ? found.releases[0] : null;
  const title = game?.title ?? (found.alsoCalled?.typed ? found.alsoCalled.title : found.title);
  return {
    title,
    officialTitle: title !== found.title ? found.title : '',
    platform: only?.platform ?? '',
    releaseYear: String(only?.year ?? found.year ?? ''),
    genre: found.genre,
  };
}

/** The server has had enough questions for this minute, from this player (429) or from everyone (503). */
export class LookupBusy extends Error {}

/** What to throw for an answer that isn't a good one. */
export const errorForStatus = (status: number): Error =>
  status === 429 || status === 503
    ? new LookupBusy('The lookup is busy.')
    : new Error(`The lookup answered ${status}.`);
