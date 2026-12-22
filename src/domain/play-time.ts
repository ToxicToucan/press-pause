/** One stretch between Start and Pause. Still running while `endedAt` is null. */
export type Play = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  /** The last time the player said they were still playing. */
  confirmedAt: string | null;
};

export type PlayTime = {
  /** Stretches that no stopping point has claimed yet, oldest first. */
  plays: Play[];
  /** Minutes from stopping points, plus or minus the player's own correction. */
  otherMinutes: number;
};

const hour = 3_600_000;
/** A longer break than this starts a new sitting. */
const longestBreak = 4 * hour;
/** After this long without a word, the app asks before it counts the time. */
const askAfter = 6 * hour;

const at = (instant: string) => new Date(instant).getTime();

/** Milliseconds. Never negative, even when the phone's clock was turned back. */
export const lengthOf = (play: Play, now: number) =>
  Math.max(0, (play.endedAt ? at(play.endedAt) : now) - at(play.startedAt));

/** The stretches of this sitting. A short break to eat doesn't start a new one. */
export function currentSitting(plays: Play[], now: number): Play[] {
  let from = plays.length;
  let next = now;
  while (from > 0) {
    const play = plays[from - 1];
    if (play.endedAt && next - at(play.endedAt) > longestBreak) break;
    next = at(play.startedAt);
    from--;
  }
  return plays.slice(from);
}

const sum = (plays: Play[], now: number) => plays.reduce((total, play) => total + lengthOf(play, now), 0);

export const sittingLength = ({ plays }: PlayTime, now: number) => sum(currentSitting(plays, now), now);

export const totalLength = ({ plays, otherMinutes }: PlayTime, now: number) =>
  Math.max(0, sum(plays, now) + otherMinutes * 60_000);

export const runningPlay = ({ plays }: Pick<PlayTime, 'plays'>) =>
  plays.find(({ endedAt }) => !endedAt) ?? null;

/** Left on for so long that it was probably not all playing. */
export const isForgotten = (play: Play, now: number) =>
  !play.endedAt && now - Math.max(at(play.startedAt), at(play.confirmedAt ?? play.startedAt)) > askAfter;

export const toMinutes = (milliseconds: number) => Math.floor(milliseconds / 60_000);

/** "1:02:09", as a clock that is counting. */
export function describeClock(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}
