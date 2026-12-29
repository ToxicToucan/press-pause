/** Which box a game comes in, by the console it is played on. */

import type { BoxSize } from '@/domain/shelves/bookcase';
import { boxKindOf, boxSizeOf } from '@/domain/shelves/box-kinds';
import { consoleJoke } from '@/domain/shelves/console-names';
import type { Game } from '@/domain/games/game';
import { shortPlatform } from '@/domain/games/platform';

import { isLongOn, type BoxLooks } from './box';

type Boxed = Pick<Game, 'title' | 'platform' | 'releaseYear'>;

/** What box a game comes in, and what its spine calls the console. */
export function packagingOf(
  { platform, releaseYear }: Boxed,
  hasJokes: boolean,
): Pick<BoxLooks, 'kind' | 'joke' | 'tag'> {
  const kind = boxKindOf(platform, releaseYear);
  const joke = hasJokes ? consoleJoke(platform, kind === 'big') : null;
  const real = platform?.trim() ? shortPlatform(platform) : null;
  return { kind, joke, tag: joke?.spine ?? (real ? [real, real] : null) };
}

/** How large its box is where an everyday case is `width` wide. */
export function sizeOfBox(game: Boxed, width: number, hasJokes: boolean): BoxSize {
  const { kind, tag } = packagingOf(game, hasJokes);
  return boxSizeOf(kind, width, isLongOn(game.title, tag));
}
