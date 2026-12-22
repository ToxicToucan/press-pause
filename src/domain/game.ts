import { ValidationError } from './errors';

export type Game = {
  id: string;
  title: string;
  /** UTC instant, ISO 8601. */
  createdAt: string;
  updatedAt: string;
};

export type Playthrough = {
  id: string;
  gameId: string;
  editionId: string;
  startedAt: string;
};

export const maxTitleLength = 200;

/** Trims the ends and otherwise keeps the title exactly as the player typed it. */
export function parseGameTitle(input: string): string {
  const title = input.trim();
  if (!title) throw new ValidationError('Type a title first.');
  // Count characters the way a person would, so emoji are not counted twice.
  if (Array.from(title).length > maxTitleLength) {
    throw new ValidationError(`Keep the title under ${maxTitleLength} characters.`);
  }
  return title;
}
