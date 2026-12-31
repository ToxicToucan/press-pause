/** The extra questions at the end of a session. */

import type { SessionDetails } from './session';

/** What the page about a session can ask besides what happened and what's next. */
export const extraQuestions = ['place', 'doing', 'accomplished', 'saveSlot', 'time'] as const;
export type ExtraQuestion = (typeof extraQuestions)[number];

type ByGame = Record<string, ExtraQuestion[]>;

/** The choices for each game as settings keep them. What can't be read counts as no choices made. */
function read(saved: string | null): ByGame {
  try {
    const value: unknown = JSON.parse(saved ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as ByGame) : {};
  } catch {
    return {};
  }
}

/** The extra ones the player answered the last time in this game. They are asked right away. */
export function toQuestions(saved: string | null, gameId: string): ExtraQuestion[] {
  const list = read(saved)[gameId];
  return Array.isArray(list) ? extraQuestions.filter((question) => list.includes(question)) : [];
}

/** One left empty isn't asked right away next time. Changing the time once is no habit, so it never is. */
export function rememberQuestions(saved: string | null, gameId: string, details: SessionDetails): string {
  const { [gameId]: _, ...others } = read(saved);
  const answered = extraQuestions.filter((question) => question !== 'time' && details[question]?.trim());
  return JSON.stringify(answered.length > 0 ? { ...others, [gameId]: answered } : others);
}
