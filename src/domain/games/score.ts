/** Reads a rating typed as 8.7, 87% or 4 stars. All of them are kept as one number. */

import { ValidationError } from '@/domain/basics/errors';

/** What a rating can be given in. Saved values. Labels can change, these can't. */
export const scales = { stars: 'Stars', ten: 'Out of 10', hundred: 'Out of 100' } as const;
export type Scale = keyof typeof scales;
const bests = { stars: 5, ten: 10, hundred: 100 } as const satisfies Record<Scale, number>;

export const isScale = (as: unknown): as is Scale => typeof as === 'string' && Object.hasOwn(scales, as);

/**
 * What the player thinks of a game. The score is a percentage with one decimal, so every scale fits
 * in it, and it fills that share of the stars. No rating is null, never 0.
 */
export type Rating = {
  score: number;
  /** So that 8.7 out of 10 is still that when it is changed. Everywhere else it is stars. */
  as: Scale;
};

const oneDecimal = (score: number) => Math.round(score * 10) / 10;
const twoDecimals = (number: number) => Number(number.toFixed(2));

/** What was saved, or null when it isn't a rating. */
export const readRating = (score: unknown, as: unknown): Rating | null =>
  typeof score === 'number' && score > 0 && score <= 100
    ? { score: oneDecimal(score), as: isScale(as) ? as : 'stars' }
    : null;

/** Nothing, or 0, is no rating. */
export const makeRating = (number: number, as: Scale): Rating | null =>
  number > 0 ? { score: Math.max(0.1, oneDecimal((number / bests[as]) * 100)), as } : null;

/** The number the player would type in a scale, such as 8.7. */
export const numberIn = (score: number, scale: Scale) => twoDecimals((score / 100) * bests[scale]);

/** How many stars are lit, such as 4.35. */
export const starsOf = ({ score }: Pick<Rating, 'score'>) => numberIn(score, 'stars');

export function describeStars(rating: Pick<Rating, 'score'>): string {
  const stars = starsOf(rating);
  return `${stars} ${stars === 1 ? 'star' : 'stars'}`;
}

/** For a cover, where the player chose percentages. A number so small that it rounds to 0 is still a rating. */
export const describePercent = ({ score }: Pick<Rating, 'score'>) => `${Math.max(1, Math.round(score))}%`;

/** For a text that leaves the app, where nothing shows how many stars there are. */
export const writeStars = (rating: Pick<Rating, 'score'>) => `${starsOf(rating)} of 5 stars`;

const written =
  /^(\d+(?:[.,]\d+)?|[.,]\d+)\s*(?:(%|percent)|(?:\/|out of|of)\s*(5|10|100)(?:\s*stars?)?|(stars?))?$/i;

/**
 * Reads a rating the way people write one. A bare number is in the scale that is picked, or in the next
 * one it fits, so 87 is never stars. 4/10, 87% and 4.5 stars say their own. Nothing, or 0, is no rating.
 */
export function parseRating(typed: string, picked: Scale): Rating | null {
  const text = typed.normalize('NFKC').trim();
  if (!text) return null;
  const [, digits, percent, outOf, stars] = written.exec(text) ?? [];
  const number = Number(digits?.replace(',', '.'));
  const order: Scale[] = ['stars', 'ten', 'hundred'];
  const said = stars ? 'stars' : percent ? 'hundred' : order.find((scale) => bests[scale] === Number(outOf));
  const as = said ?? order.slice(order.indexOf(picked)).find((scale) => number <= bests[scale]);
  if (!as || !(number <= bests[as])) {
    throw new ValidationError('Write a rating such as 4.5, 8.7/10 or 87%.');
  }
  return makeRating(number, as);
}
