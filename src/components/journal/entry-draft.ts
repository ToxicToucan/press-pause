/** What is typed on the form of a note, and turning it into what is saved. */

import {
  noCounter,
  parseCount,
  parseReminder,
  parseStep,
  parseTarget,
  type Counter,
  type TypedReminder,
} from '@/domain/journal/counter';
import { blankEntry, type Entry, type EntryDetails } from '@/domain/journal/entry';
import type { EntryKind } from '@/domain/journal/entry-kinds';
import type { WriteParams } from './entry-actions';

/** Everything on the page as typed. Numbers become numbers on Save. */
export type EntryDraft = Omit<EntryDetails, 'counter' | 'reminders'> & {
  kind: EntryKind;
  counts: boolean;
  count: string;
  target: string;
  step: string;
  unit: string;
  autoFinish: boolean;
  reminders: TypedReminder[];
  /** Set when a note is really a new place or character. */
  filedAs?: FiledAs;
  /** A to-do counts, has steps, or does neither. */
  hasSteps: boolean;
};

const numberText = (value: number | null) => (value === null ? '' : String(value));

/** A counter as a form needs it. The numbers are text there, since a field can be empty or half typed. */
const counterText = ({ count, target, step, unit, autoFinish }: Counter) => ({
  counts: count !== null,
  count: numberText(count),
  target: numberText(target),
  step: numberText(step),
  unit: unit ?? '',
  autoFinish,
});

/** What a note can be saved as instead. */
export type FiledAs = 'place' | 'character';

/**
 * An empty form for a new note or to-do. `start` is what is known already, such as the place it was started
 * from.
 */
export function newDraft(kind: EntryKind, start: Partial<EntryDetails> = {}): EntryDraft {
  // A form keeps text where the journal keeps numbers, and empty text where the journal keeps null.
  const { counter, reminders: _, ...details } = { ...blankEntry, ...start };
  return {
    ...details,
    kind,
    reminders: [],
    hasSteps: false,
    ...counterText(counter),
    autoFinish: true,
  };
}

/** Turns a new to-do into a checklist or a counter, and keeps steps already typed. */
export function shapeDraft(draft: EntryDraft, shape: WriteParams['shape']): EntryDraft {
  if (shape === 'counter') return { ...draft, counts: true, hasSteps: false };
  if (shape !== 'checklist') return draft;
  const steps = draft.steps.length > 0 ? draft.steps : [blankStep];
  return { ...draft, counts: false, hasSteps: true, steps };
}

/** A saved entry as the form shows it. Numbers become text, because that is what a text box holds. */
export function toDraft(entry: Entry): EntryDraft {
  const {
    text,
    aliases,
    details,
    place,
    placeId,
    otherPlaceIds,
    discoveryIds,
    personIds,
    discoveryType,
    tabId,
    needsReturn,
    stage,
    needs,
    clues,
    solution,
    pinned,
    kind,
    counter,
  } = entry;
  const parts = {
    text,
    aliases,
    details,
    place,
    placeId,
    otherPlaceIds,
    discoveryIds,
    personIds,
    discoveryType,
    tabId,
    needsReturn,
    stage,
    needs,
    clues,
    solution,
    pinned,
    kind,
  };
  const hasSteps = entry.steps.length > 0;
  return {
    ...parts,
    steps: entry.steps.map(({ id, text: step, optional }) => ({
      id,
      text: step,
      optional,
    })),
    hasSteps,
    reminders: entry.reminders.map(({ id, at, text: then }) => ({
      id,
      at: String(at),
      text: then ?? '',
    })),
    ...counterText(counter),
    autoFinish: (counter.count === null && !hasSteps) || counter.autoFinish,
  };
}

/** The count on the form, as numbers. */
function readCounter(draft: EntryDraft): Counter {
  // Only an item asks how many, and one that is filed somewhere else keeps its number.
  if (draft.kind !== 'todo') {
    return draft.count.trim() ? { ...noCounter, count: parseCount(draft.count) } : noCounter;
  }
  // A checklist has no count, only whether its last step finishes it.
  if (!draft.counts) return { ...noCounter, autoFinish: draft.hasSteps && draft.autoFinish };
  return {
    count: parseCount(draft.count),
    target: parseTarget(draft.target),
    step: parseStep(draft.step),
    unit: draft.unit,
    autoFinish: draft.autoFinish,
  };
}

/** The parts only a to-do has, ready to save. */
export function readGoal(draft: EntryDraft): Pick<EntryDetails, 'counter' | 'reminders' | 'steps'> {
  const isTodo = draft.kind === 'todo';
  return {
    counter: readCounter(draft),
    reminders:
      isTodo && draft.counts
        ? draft.reminders.filter(({ at, text }) => at.trim() || text.trim()).map(parseReminder)
        : [],
    steps: isTodo && draft.hasSteps ? draft.steps : [],
  };
}

/** The same parts as lines of text, for where there is only room for words. Empty when nothing was filled in. */
export function goalWords({ counts, count, target, unit, reminders, hasSteps, steps }: EntryDraft): string {
  if (hasSteps) {
    return steps
      .filter(({ text }) => text.trim())
      .map(({ text, optional }) => `- ${text.trim()}${optional ? ' (optional)' : ''}`)
      .join('\n');
  }
  const [what, soFar, total] = [unit, count, target].map((typed) => typed.trim());
  const then = reminders.filter(({ at, text }) => at.trim() || text.trim());
  if (!counts || !(what || soFar || total || then.length > 0)) return '';
  const numbers = total ? `${soFar || 0} of ${total}` : soFar;
  return [
    `- ${[what, numbers].filter(Boolean).join(': ') || 'Counter'}`,
    ...then.map(({ at, text }) => `- At ${at.trim() || '?'}: ${text.trim() || 'remind me'}`),
  ].join('\n');
}

/** What it is called when the first box is left empty, from whatever else was filled in. Null when nothing was. */
export function nameFor(draft: EntryDraft): string | null {
  const { kind, counts, hasSteps, steps, unit, count, target, needs, clues, details } = draft;
  const words = (list: (string | null | undefined)[]) => list.find((text) => text?.trim())?.trim() ?? null;
  if (kind === 'todo') {
    if (hasSteps) return words([...steps.map(({ text }) => text), details]);
    if (counts) return words([unit, details]) ?? (count.trim() || target.trim() ? 'Counter' : null);
  }
  return words([details, needs, ...clues.map(({ text }) => text)]);
}

export const blankStep = { id: null, text: '', optional: false };
