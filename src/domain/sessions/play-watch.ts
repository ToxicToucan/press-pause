/**
 * What the PC version says about the game that runs there, once a second. The rules behind it are in
 * desktop/watch, and these are the same names.
 */
export type WhyPaused = 'still' | 'away' | 'asleep' | 'long';

export type PlayPhase =
  | { is: 'playing'; since: number }
  /** `since` is when playing ended, before the wait. */
  | { is: 'paused'; since: number; why: WhyPaused }
  /** Paused by the player, who is also the one to start it again. */
  | { is: 'held'; since: number };

export type GameRules = {
  /** Seconds in which nothing has to happen before the timer pauses. */
  wait: number;
  /** Whether a moving picture, such as a cutscene, keeps it running. */
  looks: boolean;
};

export type WatchedGame = {
  /** Its path on this PC, which never goes in the journal: it often has a person's name in it. */
  key: string;
  name: string;
  journalId: string | null;
  rules: GameRules;
  openedAt: number;
};

export type PlayStatus = {
  at: number;
  game: WatchedGame | null;
  phase: PlayPhase | null;
  quiet: number;
  news: number | null;
  isMoving: boolean;
  closed: { key: string; journalId: string | null; endedAt: number } | null;
  /** A program that was in front and isn't known as a game. */
  unknown: { key: string; name: string } | null;
};

export type GameChoice = { name: string; isGame: boolean; rules: GameRules; journalId: string | null };

/** Kept on the PC, beside the journal. */
export type WatchSettings = {
  isOn: boolean;
  /** Whether the timer starts together with a game. */
  starts: boolean;
  /** Whether the page of the game comes up when it starts. Older settings don't say. */
  opens?: boolean;
  games: Record<string, GameChoice>;
};

/** The program of a game in the journal. */
export const programOf = (settings: WatchSettings, gameId: string): string | null =>
  Object.entries(settings.games).findLast(([, game]) => game.isGame && game.journalId === gameId)?.[0] ??
  null;

/** Time the timer left out by itself. `until` is null while it is still paused. */
export type LeftOut = { gameId: string; from: number; until: number | null; why: WhyPaused };

export const usualRules: GameRules = { wait: 60, looks: true };

export const waits = [
  { id: '30', label: '30 seconds' },
  { id: '60', label: '1 minute' },
  { id: '120', label: '2 minutes' },
  { id: '300', label: '5 minutes' },
  { id: '600', label: '10 minutes' },
] as const;

export const whyWords: Record<WhyPaused, string> = {
  still: 'nothing moved',
  away: 'you were in another window',
  asleep: 'the PC was asleep',
  long: 'nobody touched it for 45 minutes',
};

/** What the timer does right now, in one line. */
export function describeWatch({ game, phase, quiet, isMoving }: PlayStatus): string {
  if (!game || !phase) return 'No game is running.';
  if (phase.is === 'held') return `${game.name} is open. The timer waits for you.`;
  if (phase.is === 'paused') return `${game.name} is paused, because ${whyWords[phase.why]}.`;
  if (isMoving) return `Timing ${game.name}. The picture is moving, so it stays on.`;
  const left = game.rules.wait - quiet;
  return quiet >= 10 ? `Timing ${game.name}. It pauses in ${left} s.` : `Timing ${game.name}.`;
}

export const minutesOf = ({ from, until }: LeftOut, now: number) =>
  Math.max(0, ((until ?? now) - from) / 60_000);
