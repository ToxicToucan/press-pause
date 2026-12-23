import { ValidationError } from './errors';

/** Saved values. Labels can change, these can't. The review itself is on the game, apart from these. */
export const thoughtKinds = {
  first: 'First impressions',
  midway: 'Partway through',
  later: 'Looking back',
} as const;
export type ThoughtKind = keyof typeof thoughtKinds;

export type ThoughtDetails = {
  kind: ThoughtKind;
  text: string;
  /** A day such as 2026-12-24. */
  day: string;
};

/** What the player thought of a game on one day. A later one never replaces it. */
export type GameThought = ThoughtDetails & { id: string; gameId: string };

const longestText = 20_000;

export function parseThought({ kind, text: typed, day }: ThoughtDetails): ThoughtDetails {
  const text = typed.trim();
  if (!text) throw new ValidationError('Write something first.');
  if (Array.from(text).length > longestText) {
    throw new ValidationError(`Keep it under ${longestText.toLocaleString('en')} characters.`);
  }
  return { kind, text, day };
}

/** One part of a game with its own stars, such as Music. Stars run from 0.5 to 5 in halves. */
export type PartRating = { name: string; stars: number };

export const longestPartName = 30;
const mostParts = 12;

/** Offered to someone who has no parts of their own yet. */
export const partIdeas = ['Story', 'Gameplay', 'Music', 'Looks'];

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const hasPart = (parts: { name: string }[], name: string) =>
  parts.some((part) => sameName(part.name, name));

/** Names worth offering for this game: the player's own from other games first. */
export function partsToOffer(others: PartRating[][], current: { name: string }[]): string[] {
  const names: string[] = [];
  for (const name of [...others.flat().map((part) => part.name), ...partIdeas]) {
    if (!names.some((known) => sameName(known, name)) && !hasPart(current, name)) names.push(name);
  }
  return names.slice(0, 8);
}

/** Leaves out parts without stars, because those say nothing. */
export function parseParts(typed: { name: string; stars: number | null }[]): PartRating[] {
  const parts: PartRating[] = [];
  for (const { name: written, stars } of typed) {
    const name = written.replace(/\s+/g, ' ').trim();
    if (stars === null || !name) continue;
    if (Array.from(name).length > longestPartName) {
      throw new ValidationError(`Keep each name under ${longestPartName} characters.`);
    }
    if (!hasPart(parts, name)) parts.push({ name, stars });
  }
  if (parts.length > mostParts) throw new ValidationError(`Rate up to ${mostParts} parts.`);
  return parts;
}

const isPart = (item: unknown): item is PartRating => {
  const part = item as Partial<PartRating> | null;
  return (
    typeof part?.name === 'string' &&
    part.name.trim() !== '' &&
    typeof part.stars === 'number' &&
    Number.isInteger(part.stars * 2) &&
    part.stars >= 0.5 &&
    part.stars <= 5
  );
};

/** Reads what was saved. Anything that isn't a rating is left out. */
export function toParts(saved: string | null): PartRating[] {
  try {
    const list: unknown = JSON.parse(saved ?? '[]');
    return Array.isArray(list) ? list.filter(isPart).map(({ name, stars }) => ({ name, stars })) : [];
  } catch {
    return [];
  }
}

export const fromParts = (parts: PartRating[]): string | null =>
  parts.length > 0 ? JSON.stringify(parts) : null;
