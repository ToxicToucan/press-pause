/** What a stopping point is, and the rules for what can be saved. */

import { ValidationError } from '@/domain/basics/errors';

/** What the player writes when they stop. Any one of the texts is enough, and so is the time. */
export type SessionDetails = {
  place: string | null;
  /** What they were in the middle of. */
  doing: string | null;
  /** Where they go next, typed. A to-do they picked instead is `nextTodoId`, and never both. */
  nextStep: string | null;
  nextTodoId?: string | null;
  accomplished: string | null;
  notes: string | null;
  /** The slot or file they saved the game in. */
  saveSlot?: string | null;
  /** When they played, which can be before they wrote it down. */
  playedAt: string;
  minutes: number | null;
};

export type Session = SessionDetails & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  /** The to-dos that were its goals. */
  goalIds: string[];
  createdAt: string;
  updatedAt: string;
};

export const sessionTexts = ['place', 'doing', 'nextStep', 'accomplished', 'notes', 'saveSlot'] as const;
export type SessionText = (typeof sessionTexts)[number];

const maxLength: Record<SessionText, number> = {
  place: 200,
  doing: 2_000,
  nextStep: 2_000,
  accomplished: 5_000,
  notes: 20_000,
  saveSlot: 200,
};

export const isBlankSession = (details: Pick<SessionDetails, SessionText | 'nextTodoId'>) =>
  !details.nextTodoId && sessionTexts.every((name) => !details[name]?.trim());

/** What the No notes button writes. The words are Mitch's. */
export const nothingNew = 'Played a bit, nothing noteworthy.';

/** A session that only says nothing much happened, so the last real note still tells where to go on. */
export const isUneventful = (session: Session) =>
  session.notes === nothingNew && session.hidden.length === 0 && isBlankSession({ ...session, notes: null });

/** Checks a stopping point before it is saved. */
export function parseSessionDetails(input: SessionDetails): SessionDetails {
  if (isBlankSession(input) && !input.minutes)
    throw new ValidationError('Fill in at least one of these first.');
  const parsed = { ...input };
  for (const name of sessionTexts) {
    const text = input[name]?.trim() || null;
    if (text && Array.from(text).length > maxLength[name]) {
      throw new ValidationError(`Keep each part under ${maxLength[name].toLocaleString('en')} characters.`);
    }
    parsed[name] = text;
  }
  if (parsed.nextStep) parsed.nextTodoId = null;
  if (Number.isNaN(Date.parse(input.playedAt))) throw new ValidationError('Pick the day you played.');
  return parsed;
}

/** Hours and minutes as typed. Empty means the player didn't say. */
export function parsePlayTime(hours: string, minutes: string, mostHours = 24): number | null {
  if (!hours.trim() && !minutes.trim()) return null;
  const [h, m] = [hours, minutes].map((text) => (text.trim() ? Number(text.trim()) : 0));
  const total = h * 60 + m;
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || total > mostHours * 60) {
    throw new ValidationError(`Write the time in whole hours and minutes, up to ${mostHours} hours.`);
  }
  return total || null;
}

/** The other way round, for filling in the fields. */
export const toTimeFields = (total: number | null) => ({
  hours: total && total >= 60 ? String(Math.floor(total / 60)) : '',
  minutes: total && total % 60 ? String(total % 60) : '',
});

/** The same time for places as narrow as a cover, such as 5h 25m. */
export const describeShortTime = (total: number) =>
  describePlayTime(total).replace(/ h/, 'h').replace(/ min/, 'm');

export function describePlayTime(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(' ') || '0 min';
}
