/** Asks the lookup server about a game, and only when the player taps for it. */

import { appInfo } from '@/config/app-info';
import { parseAnswer, type FoundGame } from '@/domain/games/lookup';
import type { Journal } from '@/storage/journal';

import { downloadPhoto } from '@/state/pictures/photos';
import { askWeb } from './web-answer';

/** Off until there is a server to ask. */
export const hasLookup = appInfo.lookupUrl !== '';

const patience = 12_000;

/** Sends what the player typed and nothing else. Throws for every reason it can fail. */
export async function findGames(words: string): Promise<FoundGame[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), patience);
  try {
    const address = `${appInfo.lookupUrl}/v1/games?q=${encodeURIComponent(words)}`;
    return parseAnswer(await askWeb(address, stop.signal));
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
