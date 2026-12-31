/** The rules for reviews, thoughts and ratings for parts. */

import { ValidationError } from '@/domain/basics/errors';
import { makeRating, readRating, type Rating } from './score';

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

/** Checks a thought or review before it is saved. */
export function parseThought({ kind, text: typed, day }: ThoughtDetails): ThoughtDetails {
  const text = typed.trim();
  if (!text) throw new ValidationError('Write something first.');
  if (Array.from(text).length > longestText) {
    throw new ValidationError(`Keep it under ${longestText.toLocaleString('en')} characters.`);
  }
  return { kind, text, day };
}

/** One part of a game with its own rating, such as Music. */
export type PartRating = { name: string } & Rating;

export const longestPartName = 30;
const mostParts = 12;

/** Offered to someone who has no parts of their own yet. */
const partIdeas = ['Story', 'Gameplay', 'Music', 'Looks'];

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

/** Leaves out parts without a rating, because those say nothing. */
export function parseParts(typed: { name: string; rating: Rating | null }[]): PartRating[] {
  const parts: PartRating[] = [];
  for (const { name: written, rating } of typed) {
    const name = written.replace(/\s+/g, ' ').trim();
    if (!rating || !name) continue;
    if (Array.from(name).length > longestPartName) {
      throw new ValidationError(`Keep each name under ${longestPartName} characters.`);
    }
    if (!hasPart(parts, name)) parts.push({ name, ...rating });
  }
  if (parts.length > mostParts) throw new ValidationError(`Rate up to ${mostParts} parts.`);
  return parts;
}

/** A part as it was saved, also by a build that only knew half stars, or null when it says nothing. */
export function readPart(item: unknown): PartRating | null {
  const { name, score, as, stars } = (item ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim() === '') return null;
  const rating = typeof stars === 'number' && stars <= 5 ? makeRating(stars, 'stars') : readRating(score, as);
  return rating && { name, ...rating };
}

/** Reads what was saved. Anything that isn't a rating is left out. */
export function toParts(saved: string | null): PartRating[] {
  try {
    const list: unknown = JSON.parse(saved ?? '[]');
    return Array.isArray(list) ? list.map(readPart).filter((part) => part !== null) : [];
  } catch {
    return [];
  }
}

export const fromParts = (parts: PartRating[]): string | null =>
  parts.length > 0 ? JSON.stringify(parts) : null;
