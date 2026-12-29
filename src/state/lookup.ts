/** Asks the lookup server about a game, and only when the player taps for it. */

import { appInfo } from '@/config/app-info';
import type { Game } from '@/domain/games/game';
import { parseAnswer, type FoundGame } from '@/domain/games/lookup';
import type { Journal } from '@/storage/journal';

import { downloadPhoto } from '@/state/pictures/photos';

/** Off until there is a server to ask. */
export const hasLookup = appInfo.lookupUrl !== '';

const patience = 12_000;

/** Sends what the player typed and nothing else. Throws for every reason it can fail. */
export async function findGames(words: string): Promise<FoundGame[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), patience);
  try {
    const answer = await fetch(`${appInfo.lookupUrl}/v1/games?q=${encodeURIComponent(words)}`, {
      signal: stop.signal,
    });
    if (!answer.ok) throw new Error(`The lookup answered ${answer.status}.`);
    return parseAnswer(await answer.json());
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Keeps which game it is, its wiki and its cover. The cover comes last and may
 * fail without anything being lost. Never touches what the player picked.
 */
export async function keepFound({ games, links }: Journal, gameId: string, found: FoundGame): Promise<void> {
  await games.setLookup(gameId, found.id);
  if (found.wiki && !(await links.list(gameId)).some(({ isMain }) => isMain)) {
    await links.add(
      gameId,
      { kind: 'wiki', url: found.wiki, label: null, language: null, start: null },
      { personId: null, placeId: null, entryId: null },
      true,
    );
  }
  if (!found.cover || (await games.find(gameId))?.cover) return;
  const photo = await downloadPhoto(found.cover.large);
  // The player may have picked one while it was loading.
  const game = await games.find(gameId);
  if (game && !game.cover) await games.setPhoto(gameId, 'cover', photo);
}

/** `unsure` means that the player has to pick which game it is first. */
export type Description = 'saved' | 'none' | 'unsure';

/** The number of a game in the lookup, the same for all of its regions. */
const wholeId = (id: string) => id.split('@')[0];

/** Fills in what a game is about, for one that was looked up before there were descriptions. Never guesses. */
export async function getDescription(
  { games }: Journal,
  { id, title, officialTitle, lookupId }: Game,
): Promise<Description> {
  if (!lookupId) return 'unsure';
  const found = await findGames(officialTitle ?? title);
  const same =
    found.find((one) => one.id === lookupId) ?? found.find((one) => wholeId(one.id) === wholeId(lookupId));
  if (!same) return 'unsure';
  await games.fillAbout(id, same);
  return same.description ? 'saved' : 'none';
}
