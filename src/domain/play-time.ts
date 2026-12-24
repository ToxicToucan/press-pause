/** One stretch between Start and Pause. Still running while `endedAt` is null. */
export type Play = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  /** The last time the player said they were still playing. */
  confirmedAt: string | null;
  /** The session it belongs to. Null for time from before there were sessions. */
  sittingId: string | null;
};

/** A session that has been started and not ended. Pausing the timer leaves it open. */
export type Sitting = {
  id: string;
  /** To-dos picked as goals for it. */
  goalIds: string[];
};

export type PlayTime = {
  /** Null until the player starts a session, and again once it ends. */
  sitting: Sitting | null;
  /** Stretches that no stopping point has claimed yet, oldest first. */
  plays: Play[];
  /** Minutes from stopping points, plus or minus the player's own correction. */
  otherMinutes: number;
};

const hour = 3_600_000;
/** After this long without a word, the app asks before it counts the time. */
const askAfter = 6 * hour;

const at = (instant: string) => new Date(instant).getTime();

/** Milliseconds. Never negative, even when the phone's clock was turned back. */
export const lengthOf = (play: Play, now: number) =>
  Math.max(0, (play.endedAt ? at(play.endedAt) : now) - at(play.startedAt));

/** The stretches of the open session, breaks of any length left out. */
export const sittingPlays = ({ plays, sitting }: Pick<PlayTime, 'plays' | 'sitting'>): Play[] =>
  sitting ? plays.filter(({ sittingId }) => sittingId === sitting.id) : [];

const sum = (plays: Play[], now: number) => plays.reduce((total, play) => total + lengthOf(play, now), 0);

export const sittingLength = (time: PlayTime, now: number) => sum(sittingPlays(time), now);

export const totalLength = ({ plays, otherMinutes }: PlayTime, now: number) =>
  Math.max(0, sum(plays, now) + otherMinutes * 60_000);

export const runningPlay = ({ plays }: Pick<PlayTime, 'plays'>) =>
  plays.find(({ endedAt }) => !endedAt) ?? null;

/** When a stretch that is still running has been on for so long that it was probably not all playing. */
export const asksAt = ({ startedAt, confirmedAt }: Pick<Play, 'startedAt' | 'confirmedAt'>) =>
  Math.max(at(startedAt), at(confirmedAt ?? startedAt)) + askAfter;

export const isForgotten = (play: Omit<Play, 'sittingId'>, now: number) =>
  !play.endedAt && now > asksAt(play);

export const toMinutes = (milliseconds: number) => Math.floor(milliseconds / 60_000);

/** "1:02:09", as a clock that is counting. */
export function describeClock(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}
