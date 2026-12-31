/** What a voice memo can become. */

import type { DiscoveryType, EntryKind } from '@/domain/journal/entry-kinds';
import { general, groupOfType } from '@/domain/journal/note-categories';
import type { OwnTab } from '@/domain/games/own-tab';
import type { TabId } from '@/domain/games/tabs';

/**
 * What a voice memo can be filed as. The names are in the links of players' shortcuts,
 * so they can't change. `misc` is what a plain note was called there once.
 */
export const memoKinds = {
  note: 'Note',
  todo: 'To-do',
  misc: 'Note',
  mystery: 'Mystery',
  item: 'Item',
  place: 'Place',
  person: 'Character',
  puzzle: 'Puzzle',
  code: 'Code',
  power: 'Power',
} as const satisfies Record<
  'note' | 'todo' | 'misc' | Exclude<TabId, 'journal' | 'notes' | 'script' | 'achievement'>,
  string
>;

export type MemoKind = keyof typeof memoKinds;

export const memoKindIds = Object.keys(memoKinds) as MemoKind[];

export const isMemoKind = (id: string | undefined): id is MemoKind =>
  Boolean(id && Object.hasOwn(memoKinds, id));

/** Places and characters need a name, with the rest in a box of its own. */
export const isNamed = (kind: string): kind is 'place' | 'person' => kind === 'place' || kind === 'person';

/** What was said, and for a place or character the rest about it. */
export type Words = { text: string; more: string };
export const noWords: Words = { text: '', more: '' };

const longestName = 4;

/** Splits a memo for a place or character. A few words are its name, and more than that is about it. */
export function nameFrom({ text, more }: Words): Words {
  const said = text.trim();
  const name = said.replace(/[.!?]+$/, '');
  return name.split(/\s+/).length <= longestName && !/[.!?]\s/.test(name)
    ? { text: name, more }
    : { text: '', more: [said, more.trim()].filter(Boolean).join(' ') };
}

/** The other way around, for a memo that isn't one after all. */
export function allWords({ text, more }: Words): string {
  const [name, rest] = [text.trim(), more.trim()];
  if (!name || !rest) return name || rest;
  return `${name}${/[.!?]$/.test(name) ? '' : '.'} ${rest}`;
}

/** What to say, as a question. */
export const memoQuestions: Record<MemoKind, string> = {
  note: 'What do you want to remember?',
  todo: 'What do you want to do?',
  misc: 'What do you want to remember?',
  mystery: "What don't you get yet?",
  item: 'What did you pick up?',
  place: "What's it called?",
  person: 'Who is it?',
  puzzle: "What's the puzzle?",
  code: "What's the code?",
  power: 'What can you do now?',
};

/** The kinds that make sense for a game: a note, a to-do, and the tabs it shows. */
export const memoKindsFor = (shown: TabId[]): MemoKind[] =>
  memoKindIds.filter((id) => id === 'note' || id === 'todo' || (id !== 'misc' && shown.includes(id)));

/** Where a memo goes. The player's own tab goes by its id. */
export function fileAs(
  kind: string,
  ownTabs: OwnTab[],
): { kind: EntryKind; discoveryType: DiscoveryType | null; tabId: string | null } {
  if (kind === 'todo') return { kind, discoveryType: null, tabId: null };
  if (ownTabs.some(({ id }) => id === kind)) return { kind: 'note', discoveryType: null, tabId: kind };
  const type = kind as DiscoveryType;
  if (!groupOfType(type)) return { kind: 'note', discoveryType: null, tabId: null };
  return { kind: 'discovery', discoveryType: type, tabId: null };
}

/** The name of the place `fileAs` puts it. */
export const filedIn = (kind: string, ownTabs: OwnTab[]): string =>
  ownTabs.find(({ id }) => id === kind)?.name ??
  (isMemoKind(kind) && kind !== 'note' && kind !== 'misc' ? memoKinds[kind] : general);

/** The link a shortcut opens. Leaving a part out makes the app ask for it. */
export function memoLink(scheme: string, { game, kind }: { game?: string; kind?: MemoKind }): string {
  const parts = [game && `game=${encodeURIComponent(game)}`, kind && `kind=${kind}`].filter(Boolean);
  return `${scheme}://memo${parts.length > 0 ? `?${parts.join('&')}` : ''}`;
}
