/** Asks the lookup server about a game, and only when the player taps for it. */

import { appInfo } from '@/config/app-info';
import type { Game } from '@/domain/games/game';
import { parseAnswer, pickSame, type FoundGame } from '@/domain/games/lookup';
import type { Journal } from '@/storage/journal';

import { downloadPhoto } from '@/state/pictures/photos';

/** Off until there is a server to ask. */
export const hasLookup = appInfo.lookupUrl !== '';

const patience = 12_000;

/** The server has had enough questions for this minute, from this iPhone (429) or from everyone (503). */
class LookupBusy extends Error {}

/** Sends what the player typed and nothing else. Throws for every reason it can fail. */
export async function findGames(words: string): Promise<FoundGame[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), patience);
  try {
    const answer = await fetch(`${appInfo.lookupUrl}/v1/games?q=${encodeURIComponent(words)}`, {
      signal: stop.signal,
    });
    if (answer.status === 429 || answer.status === 503) throw new LookupBusy('The lookup is busy.');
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

/** Fills in what a game is about, for one that has no description yet. Never guesses which game it is. */
export async function getDescription({ games }: Journal, game: Game): Promise<Description> {
  const same = pickSame(await findGames(game.officialTitle ?? game.title), game);
  if (!same) return 'unsure';
  await games.fillAbout(game.id, same);
  return same.description ? 'saved' : 'none';
}

/** The server takes 30 questions a minute. This asks 24, so Look it up still works meanwhile. */
const between = 2_500;
/** Long enough for the server to start a new minute. */
const rest = 60_000;
const mostRests = 2;

export const describeWait = (games: number) => {
  const minutes = Math.ceil((games * between) / 60_000);
  return minutes === 1 ? 'about a minute' : `about ${minutes} minutes`;
};

/** Waits, or ends early when `signal` calls it off. */
const pause = (time: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const end = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', end);
      resolve();
    };
    const timer = setTimeout(end, time);
    signal.addEventListener('abort', end);
  });

/**
 * Looks up one game after another, slowly enough for the server. Each is saved at once, so nothing is
 * lost when it is called off. Throws when the lookup doesn't answer.
 */
export async function getDescriptions(
  journal: Journal,
  games: Game[],
  signal: AbortSignal,
  onStep: { start: (game: Game, at: number) => void; done: (game: Game, answer: Description) => void },
): Promise<void> {
  let rests = 0;
  for (let at = 0; at < games.length && !signal.aborted;) {
    const game = games[at];
    onStep.start(game, at);
    const next = pause(between, signal);
    try {
      onStep.done(game, await getDescription(journal, game));
      rests = 0;
      at++;
    } catch (error) {
      if (!(error instanceof LookupBusy) || rests === mostRests) throw error;
      rests++;
      await pause(rest, signal);
    }
    if (at < games.length) await next;
  }
}
