/** The rules for tabs the player makes. */

import { ValidationError } from '@/domain/basics/errors';

/** A tab the player made for one game. Notes, to-dos and discoveries can be filed in it. */
export type OwnTabDetails = {
  name: string;
  /** One emoji without skin tone or variations. The app draws its own version in the theme's color. */
  emoji: string;
};
export type OwnTab = OwnTabDetails & { id: string };

/** Longer names don't fit under the icon. */
export const longestTabName = 12;

/** Checks the name of a tab the player made. */
export function parseTabName(typed: string): string {
  const name = typed.replace(/\s+/g, ' ').trim();
  if (!name) throw new ValidationError('Give the tab a name.');
  if (Array.from(name).length > longestTabName) {
    throw new ValidationError(`Keep the name to ${longestTabName} letters, so it fits on the tab.`);
  }
  return name;
}

const joiner = 0x200d;

/** How the drawings are listed, such as 1F5DD. */
export const emojiCode = (emoji: string) => emoji.codePointAt(0)!.toString(16).toUpperCase();

/**
 * The last emoji typed, so a new one replaces the old. One made of several parts, such as a
 * woman wizard, becomes its first part. Null when there is none that `isDrawn`.
 */
export function readEmoji(typed: string, isDrawn: (code: string) => boolean): string | null {
  let last: string | null = null;
  let joined = false;
  for (const letter of typed) {
    if (letter.codePointAt(0) === joiner) {
      joined = true;
      continue;
    }
    if (!joined && isDrawn(emojiCode(letter))) last = letter;
    if (letter !== '\uFE0F') joined = false;
  }
  return last;
}
